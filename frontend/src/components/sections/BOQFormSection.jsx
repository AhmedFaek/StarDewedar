/**
 * BOQFormSection
 *
 * BOQ (Bill of Quantities) request form using the unified Request design system.
 */
import { useState, useRef, useEffect, useMemo, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import InputField from '../forms/InputField'
import SearchableSelect from '../forms/SearchableSelect'
import TextAreaField from '../forms/TextAreaField'
import FileUploadField from '../forms/FileUploadField'
import SectionHeader from '../forms/SectionHeader'
import FormStepper from '../forms/FormStepper'
import SubmitBar from '../forms/SubmitBar'
import SuccessState from '../forms/SuccessState'
import DraftBanner from '../forms/DraftBanner'
import EmailSuggestion from '../forms/EmailSuggestion'
import UnknownSubmissionOutcome from '../forms/UnknownSubmissionOutcome'
import { api } from '../../utils/api'
import { isLoggedIn } from '../../utils/auth'
import { validateBOQFile } from '../../utils/fileValidation'
import { useFormSubmit } from '../../hooks/useFormSubmit.js'
import { useFormElapsedTime } from '../../hooks/useFormElapsedTime.js'
import { useRequestDraft } from '../../hooks/useRequestDraft.js'
import { useNotification } from '../../hooks/useNotification.js'
import { getAllowedEgyptianPhoneInput, isValidEgyptianPhoneNumber } from '../../utils/egyptianPhone.js'

const BOQ_ACCEPT = '.pdf,.xls,.xlsx,.csv'
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const BOQ_MAX_REQUIREMENTS = 10000

export default function BOQFormSection({
  visible = true,
  sharedContact = null,
  onSharedContactChange = null,
}) {
  const { t } = useTranslation()
  const { showSuccess, showError } = useNotification()
  const formRef = useRef(null)

  const [formData, setFormData] = useState({
    name: '',
    company_name: '',
    email: '',
    phone: '',
    project_name: '',
    project_location: '',
    project_type: '',
    custom_project_type: '',
    additional_requirements: '',
  })
  const [prefilled, setPrefilled] = useState({ name: false, company_name: false, email: false, phone: false })
  const [boqFile, setBoqFile] = useState(null)
  const [supportingFiles, setSupportingFiles] = useState([])
  const [errors, setErrors] = useState({})
  const [submittedData, setSubmittedData] = useState(null)
  const editedFieldsRef = useRef(new Set())

  const handleRestoreDraft = useCallback((restored) => {
    setFormData((prev) => {
      const next = { ...prev }
      for (const key of [
        'name',
        'company_name',
        'email',
        'phone',
        'project_name',
        'project_location',
        'project_type',
        'custom_project_type',
        'additional_requirements',
      ]) {
        if (!editedFieldsRef.current.has(key) && restored[key]) {
          next[key] = restored[key]
        }
      }
      return next
    })
    if (onSharedContactChange) {
      onSharedContactChange({
        ...(restored.name ? { fullName: restored.name } : {}),
        ...(restored.email ? { email: restored.email } : {}),
        ...(restored.phone ? { phone: restored.phone } : {}),
      })
    }
  }, [onSharedContactChange])

  const draftData = useMemo(() => ({
    name: formData.name,
    company_name: formData.company_name,
    email: formData.email,
    phone: formData.phone,
    project_name: formData.project_name,
    project_location: formData.project_location,
    project_type: formData.project_type,
    custom_project_type: formData.custom_project_type,
    additional_requirements: formData.additional_requirements,
  }), [
    formData.name,
    formData.company_name,
    formData.email,
    formData.phone,
    formData.project_name,
    formData.project_location,
    formData.project_type,
    formData.custom_project_type,
    formData.additional_requirements,
  ])

  const {
    savedAt: draftSavedAt,
    restoredAt: draftRestoredAt,
    showRestoreBanner,
    storageError: draftStorageError,
    canSaveDraft,
    saveDraftNow,
    clearDraft,
    dismissRestoreBanner,
  } = useRequestDraft({
    formType: 'boq',
    data: draftData,
    onRestore: handleRestoreDraft,
    enabled: !submittedData,
  })

  const [boqUploadKey, setBoqUploadKey] = useState(0)
  const [supportingUploadKey, setSupportingUploadKey] = useState(0)

  const [turnstileToken, setTurnstileToken] = useState(null)
  const turnstileRef = useRef(null)
  const honeypotRef = useRef(null)
  const { getElapsedMs, reset: resetElapsedTime } = useFormElapsedTime({ visible })
  const [unknownOutcome, setUnknownOutcome] = useState(false)

  // Sync shared contact values when switching between tabs
  useEffect(() => {
    if (!sharedContact) return
    setFormData((prev) => {
      const next = { ...prev }
      let changed = false
      if (!prev.name && sharedContact.fullName) {
        next.name = sharedContact.fullName
        changed = true
      }
      if (!prev.email && sharedContact.email) {
        next.email = sharedContact.email
        changed = true
      }
      if (!prev.phone && sharedContact.phone) {
        next.phone = sharedContact.phone
        changed = true
      }
      return changed ? next : prev
    })
  }, [sharedContact])

  useEffect(() => {
    if (!isLoggedIn()) return
    api.getMe()
      .then((user) => {
        if (!user) return
        setFormData((prev) => ({
          ...prev,
          name: user.name || prev.name,
          company_name: user.company_name || prev.company_name,
          email: user.email || prev.email,
          phone: user.phone_number || prev.phone,
        }))
        setPrefilled({
          name: Boolean(user.name),
          company_name: Boolean(user.company_name),
          email: Boolean(user.email),
          phone: Boolean(user.phone_number),
        })
      })
      .catch(() => {})
  }, [])

  const validateField = (name, value) => {
    const str = String(value ?? '').trim()
    switch (name) {
      case 'name':
        return str.length < 2 ? t('requestBOQ.validation.nameRequired') : ''
      case 'company_name':
        return str.length < 2 ? t('requestBOQ.validation.companyRequired') : ''
      case 'email':
        return !str || !EMAIL_REGEX.test(str) ? t('requestBOQ.validation.emailInvalid') : ''
      case 'phone':
        return !isValidEgyptianPhoneNumber(str) ? t('phone.invalid') : ''
      case 'project_name':
        return str.length < 2 ? t('requestBOQ.validation.projectNameRequired') : ''
      case 'project_location':
        return str.length < 2 ? t('requestBOQ.validation.projectLocationRequired') : ''
      case 'project_type':
        return !str ? t('requestBOQ.validation.projectTypeRequired') : ''
      default:
        return ''
    }
  }

  const validate = () => {
    const e = {}
    for (const field of ['name', 'company_name', 'email', 'phone', 'project_name', 'project_location', 'project_type']) {
      const msg = validateField(field, formData[field])
      if (msg) e[field] = msg
    }
    if (!boqFile) {
      e.boq_file = t('requestBOQ.validation.boqFileRequired')
    }
    return e
  }

  const handleChange = (e) => {
    const { name, value } = e.target
    editedFieldsRef.current.add(name)
    setFormData((prev) => ({ ...prev, [name]: value }))
    if (onSharedContactChange && (name === 'name' || name === 'email')) {
      onSharedContactChange(name === 'name' ? { fullName: value } : { email: value })
    }
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: validateField(name, value) }))
    }
  }

  const handleFieldBlur = (name) => () => {
    setErrors((prev) => ({ ...prev, [name]: validateField(name, formData[name]) }))
  }

  const applyEmailSuggestion = (email) => {
    editedFieldsRef.current.add('email')
    setFormData((prev) => ({ ...prev, email }))
    setErrors((prev) => ({ ...prev, email: '' }))
    onSharedContactChange?.({ email })
  }

  const handlePhoneChange = (e) => {
    const value = getAllowedEgyptianPhoneInput(e)
    if (value === null) {
      setErrors((prev) => ({ ...prev, phone: t('phone.invalid') }))
      return
    }
    editedFieldsRef.current.add('phone')
    setFormData((prev) => ({ ...prev, phone: value }))
    onSharedContactChange?.({ phone: value })
    if (errors.phone) {
      setErrors((prev) => ({ ...prev, phone: validateField('phone', value) }))
    }
  }

  const handleBOQFilesChange = (nextFiles) => {
    const nextFile = nextFiles[0] || null
    setBoqFile(nextFile)
    if (nextFile && errors.boq_file) {
      setErrors((prev) => ({ ...prev, boq_file: '' }))
    }
  }

  const handleSupportingFilesChange = (nextFiles) => {
    setSupportingFiles(nextFiles)
  }

  const resetTurnstile = () => {
    setTurnstileToken(null)
    turnstileRef.current?.reset()
  }

  const { isSubmitting, handleSubmit: submitForm } = useFormSubmit({
    onSubmit: () => {
      setUnknownOutcome(false)
      const payload = new FormData()

      payload.append('name', formData.name)
      payload.append('company_name', formData.company_name)
      payload.append('email', formData.email)
      payload.append('phone', formData.phone)

      payload.append('project_name', formData.project_name)
      payload.append('project_location', formData.project_location)
      payload.append('project_type', formData.project_type)

      const customTypeNote =
        formData.project_type === 'other' && formData.custom_project_type.trim()
          ? `[${t('requestBOQ.customProjectType', 'Project type')}: ${formData.custom_project_type.trim()}]`
          : ''
      const combinedRequirements = [customTypeNote, formData.additional_requirements.trim()]
        .filter(Boolean)
        .join('\n')
        .slice(0, BOQ_MAX_REQUIREMENTS)

      if (combinedRequirements) {
        payload.append('additional_requirements', combinedRequirements)
      }

      payload.append('boq_file', boqFile)
      supportingFiles.forEach((file) => {
        payload.append('supporting_docs', file)
      })
      payload.append('sdc_ref', honeypotRef.current?.value || '')

      return api.sendBOQRequest(payload, turnstileToken, getElapsedMs())
    },
    successMessage: t('requestBOQ.successMsg'),
    onSuccess: (result) => {
      setSubmittedData({
        referenceId: result?.data?.id || result?.id || `BOQ-${Date.now().toString(36).toUpperCase()}`,
        projectName: formData.project_name,
        projectLocation: formData.project_location,
        boqFileName: boqFile?.name || '',
        supportingCount: supportingFiles.length,
      })

      clearDraft()
      resetElapsedTime()
      setFormData((prev) => ({
        name: isLoggedIn() ? prev.name : '',
        company_name: isLoggedIn() ? prev.company_name : '',
        email: isLoggedIn() ? prev.email : '',
        phone: isLoggedIn() ? prev.phone : '',
        project_name: '',
        project_location: '',
        project_type: '',
        custom_project_type: '',
        additional_requirements: '',
      }))
      setBoqFile(null)
      setSupportingFiles([])
      setErrors({})
      setBoqUploadKey((k) => k + 1)
      setSupportingUploadKey((k) => k + 1)
      resetTurnstile()
    },
    onError: (error) => {
      if ((error?.code || error?.data?.code) === 'OPTIONAL_AUTH_INVALID') {
        return true
      }
      if (['FORM_TIMING_MISSING', 'FORM_TOO_FAST'].includes(error?.code || error?.data?.code)) {
        return false
      }
      resetTurnstile()
      return false
    },
    onUnknownOutcome: () => {
      setUnknownOutcome(true)
      return true
    },
    ambiguousNetworkError: true,
    t,
  })

  const scrollToFirstError = (validationErrors) => {
    const firstKey = Object.keys(validationErrors)[0]
    if (!firstKey || !formRef.current) return
    const selector = firstKey === 'boq_file' ? '#boq-primary-file' : `[name="${firstKey}"]`
    const target = formRef.current.querySelector(selector)
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' })
      target.focus()
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const validationErrors = validate()
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors)
      scrollToFirstError(validationErrors)
      showError(t('requestPage.fixErrorsToast', 'Please complete the highlighted required fields before submitting.'))
      return
    }
    if (!turnstileToken) {
      showError(t('requestPage.completeSecurityCheck', 'Complete the security check above to submit'))
      return
    }
    setErrors({})
    await submitForm()
  }

  const handleSaveDraft = () => {
    const res = saveDraftNow()
    if (res.ok) {
      showSuccess(t('requestPage.draftSavedToast', 'Draft saved locally.'))
    }
  }

  const handleDiscardDraft = () => {
    clearDraft()
    editedFieldsRef.current.clear()
    setFormData((prev) => ({
      name: prefilled.name ? prev.name : '',
      company_name: prefilled.company_name ? prev.company_name : '',
      email: prefilled.email ? prev.email : '',
      phone: prefilled.phone ? prev.phone : '',
      project_name: '',
      project_location: '',
      project_type: '',
      custom_project_type: '',
      additional_requirements: '',
    }))
    setErrors({})
  }

  const handleFocusFirstMissing = () => {
    const validationErrors = validate()
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors)
      scrollToFirstError(validationErrors)
    }
  }

  const handleStepClick = (stepId) => {
    const el = document.getElementById(`boq-section-${stepId}`)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  const customTypePrefix =
    formData.project_type === 'other' && formData.custom_project_type.trim()
      ? `[${t('requestBOQ.customProjectType', 'Project type')}: ${formData.custom_project_type.trim()}]\n`
      : ''
  const maxRequirementsLength = Math.max(0, BOQ_MAX_REQUIREMENTS - customTypePrefix.length)

  const projectTypeOptions = [
    { value: 'industrial',      label: t('requestBOQ.projectTypes.industrial') },
    { value: 'commercial',      label: t('requestBOQ.projectTypes.commercial') },
    { value: 'residential',     label: t('requestBOQ.projectTypes.residential') },
    { value: 'infrastructure',  label: t('requestBOQ.projectTypes.infrastructure') },
    { value: 'electrical',      label: t('requestBOQ.projectTypes.electrical') },
    { value: 'other',           label: t('requestBOQ.projectTypes.other') },
  ]

  // Live section completion states
  const section1Valid =
    formData.name.trim().length >= 2 &&
    formData.company_name.trim().length >= 2 &&
    EMAIL_REGEX.test(formData.email.trim()) &&
    isValidEgyptianPhoneNumber(formData.phone)

  const section2Valid =
    formData.project_name.trim().length >= 2 &&
    formData.project_location.trim().length >= 2 &&
    Boolean(formData.project_type)

  const section3Valid = Boolean(boqFile)

  const requiredChecks = [
    formData.name.trim().length >= 2,
    formData.company_name.trim().length >= 2,
    EMAIL_REGEX.test(formData.email.trim()),
    isValidEgyptianPhoneNumber(formData.phone),
    formData.project_name.trim().length >= 2,
    formData.project_location.trim().length >= 2,
    Boolean(formData.project_type),
    Boolean(boqFile),
  ]
  const missingCount = requiredChecks.filter((ok) => !ok).length
  const isReady = missingCount === 0 && Boolean(turnstileToken)

  const stepperSteps = [
    { id: 'customer', label: t('requestBOQ.step1', 'Customer'), completed: section1Valid, active: !section1Valid },
    { id: 'project', label: t('requestBOQ.step2', 'Project'), completed: section2Valid, active: section1Valid && !section2Valid },
    {
      id: 'documents',
      label: t('requestBOQ.step3', 'Documents'),
      completed: section3Valid,
      active: section1Valid && section2Valid && !section3Valid,
      badge: section3Valid ? t('requestBOQ.boqAttached', 'BOQ attached') : '',
    },
  ]

  return (
    <div
      className={`lg:col-span-8 bg-white p-4 sm:p-6 lg:p-10 rounded-b-2xl lg:rounded-b-none lg:rounded-e-2xl ${visible ? '' : 'hidden'}`}
      aria-hidden={!visible}
    >
      <div className="max-w-3xl">
        {submittedData ? (
          <SuccessState
            referenceId={submittedData.referenceId}
            title={t('requestBOQ.successTitle', 'BOQ Request Received')}
            responseTime={t('requestBOQ.successResponseTime', 'Our estimation team will review your Bill of Quantities and deliver an itemized quote within 24–48 hours.')}
            summaryItems={[
              { label: t('requestBOQ.projectName'), value: submittedData.projectName },
              { label: t('requestBOQ.projectLocation'), value: submittedData.projectLocation },
              { label: t('requestBOQ.boqFile'), value: submittedData.boqFileName },
              {
                label: t('requestBOQ.supportingDocs'),
                value: submittedData.supportingCount > 0
                  ? t('requestBOQ.supportingFilesCount', { count: submittedData.supportingCount, defaultValue: `${submittedData.supportingCount} file(s)` })
                  : t('requestPage.noneAttached', 'None attached'),
              },
            ]}
            nextSteps={[
              t('requestPage.nextSteps.boqStep1Title', 'Submission received'),
              t('requestPage.nextSteps.boqStep2Title', 'BOQ review (24–48h)'),
              t('requestPage.nextSteps.boqStep3Title', 'Itemized quote delivered'),
            ]}
            onReset={() => {
              clearDraft()
              setSubmittedData(null)
            }}
          />
        ) : (
          <>
            <FormStepper steps={stepperSteps} onStepClick={handleStepClick} />
            {showRestoreBanner && (
              <DraftBanner
                restoredAt={draftRestoredAt}
                onDiscard={handleDiscardDraft}
                onDismiss={dismissRestoreBanner}
              />
            )}
            {unknownOutcome && <UnknownSubmissionOutcome requestType="boq" />}

            <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-8">
              <div aria-hidden="true" style={{ position: 'absolute', width: '1px', height: '1px', padding: 0, margin: '-1px', overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0 }}>
                <input ref={honeypotRef} type="text" name="sdc_ref" tabIndex={-1} autoComplete="off" />
              </div>

              {/* ─── Section 01: Customer Information ─────────────────────── */}
              <div id="boq-section-customer" className="scroll-mt-28">
                <SectionHeader
                  number="01"
                  title={t('requestBOQ.section1Title')}
                  completed={section1Valid}
                />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <InputField
                    id="boq-full-name"
                    label={t('requestBOQ.fullName')}
                    name="name"
                    placeholder={t('requestBOQ.fullNamePlaceholder')}
                    value={formData.name}
                    onChange={handleChange}
                    onBlur={handleFieldBlur('name')}
                    helperText={prefilled.name ? t('requestPage.fromAccount', 'From your account') : ''}
                    required
                    error={errors.name}
                    variant="bordered"
                  />
                  <InputField
                    id="boq-company-name"
                    label={t('requestBOQ.companyName')}
                    name="company_name"
                    placeholder={t('requestBOQ.companyNamePlaceholder')}
                    value={formData.company_name}
                    onChange={handleChange}
                    onBlur={handleFieldBlur('company_name')}
                    helperText={prefilled.company_name ? t('requestPage.fromAccount', 'From your account') : ''}
                    required
                    error={errors.company_name}
                    variant="bordered"
                  />
                  <div>
                    <InputField
                      id="boq-email"
                      label={t('requestBOQ.emailAddress')}
                      type="email"
                      dir="ltr"
                      name="email"
                      placeholder="name@company.com"
                      value={formData.email}
                      onChange={handleChange}
                      onBlur={handleFieldBlur('email')}
                      success={EMAIL_REGEX.test(formData.email.trim())}
                      helperText={prefilled.email ? t('requestPage.fromAccount', 'From your account') : ''}
                      required
                      error={errors.email}
                      variant="bordered"
                    />
                    <EmailSuggestion email={formData.email} onSelect={applyEmailSuggestion} />
                  </div>
                  <InputField
                    id="boq-phone"
                    label={t('requestBOQ.phoneNumber')}
                    type="tel"
                    inputMode="tel"
                    dir="ltr"
                    name="phone"
                    prefix={<span className="font-mono text-xs text-slate-600" dir="ltr">EG +20</span>}
                    placeholder="01X XXXX XXXX"
                    value={formData.phone}
                    onChange={handlePhoneChange}
                    onBlur={handleFieldBlur('phone')}
                    success={isValidEgyptianPhoneNumber(formData.phone)}
                    helperText={
                      prefilled.phone
                        ? t('requestPage.fromAccount', 'From your account')
                        : t('requestPage.phoneHint', 'Format: 01X XXXX XXXX or +201XXXXXXXXX')
                    }
                    required
                    error={errors.phone}
                    variant="bordered"
                  />
                </div>
              </div>

              {/* ─── Section 02: Project Details ──────────────────────────── */}
              <div id="boq-section-project" className="scroll-mt-28">
                <SectionHeader
                  number="02"
                  title={t('requestBOQ.section2Title')}
                  completed={section2Valid}
                />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <InputField
                    id="boq-project-name"
                    label={t('requestBOQ.projectName')}
                    name="project_name"
                    placeholder={t('requestBOQ.projectNamePlaceholder')}
                    value={formData.project_name}
                    onChange={handleChange}
                    onBlur={handleFieldBlur('project_name')}
                    required
                    error={errors.project_name}
                    variant="bordered"
                  />
                  <InputField
                    id="boq-project-location"
                    label={t('requestBOQ.projectLocation')}
                    name="project_location"
                    placeholder={t('requestBOQ.projectLocationPlaceholder')}
                    value={formData.project_location}
                    onChange={handleChange}
                    onBlur={handleFieldBlur('project_location')}
                    required
                    error={errors.project_location}
                    variant="bordered"
                  />
                  <div className="md:col-span-2">
                    <SearchableSelect
                      id="boq-project-type"
                      label={t('requestBOQ.projectType')}
                      name="project_type"
                      value={formData.project_type}
                      onChange={handleChange}
                      onBlur={handleFieldBlur('project_type')}
                      options={projectTypeOptions}
                      placeholder={t('requestBOQ.projectTypePlaceholder')}
                      searchPlaceholder={t('requestBOQ.searchProjectType', 'Search project types...')}
                      required
                      success={Boolean(formData.project_type)}
                      error={errors.project_type}
                      disabled={isSubmitting}
                    />
                  </div>
                  {formData.project_type === 'other' && (
                    <div className="md:col-span-2">
                      <InputField
                        id="boq-custom-project-type"
                        label={t('requestBOQ.customProjectType', 'Specify Project Type')}
                        name="custom_project_type"
                        placeholder={t('requestBOQ.customProjectTypePlaceholder', 'e.g. Water treatment facility')}
                        value={formData.custom_project_type}
                        onChange={handleChange}
                        maxLength={100}
                        variant="bordered"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* ─── Section 03: BOQ & Supporting Documents ───────────────── */}
              <div id="boq-section-documents" className="scroll-mt-28">
                <SectionHeader
                  number="03"
                  title={t('requestBOQ.section3Title')}
                  completed={section3Valid}
                />
                <div className="space-y-5">
                  {/* Equal-height dual upload columns; stack below 900px */}
                  <div className="grid grid-cols-1 min-[900px]:grid-cols-2 gap-5 items-start">
                    <FileUploadField
                      key={boqUploadKey}
                      id="boq-primary-file"
                      label={t('requestBOQ.boqFile')}
                      name="boq_file"
                      accept={BOQ_ACCEPT}
                      required
                      maxFiles={1}
                      validateFile={validateBOQFile}
                      files={boqFile ? [boqFile] : []}
                      onFilesChange={handleBOQFilesChange}
                      description={t('requestBOQ.boqFileDesc')}
                      helperText={t('fileValidation.boqAllowedTypes')}
                      error={errors.boq_file}
                      disabled={isSubmitting}
                    />

                    <FileUploadField
                      key={supportingUploadKey}
                      id="boq-supporting-docs"
                      label={t('requestBOQ.supportingDocs')}
                      optionalLabel={t('requestPage.optionalTag', '(optional)')}
                      name="supporting_docs"
                      accept={BOQ_ACCEPT}
                      multiple
                      maxFiles={5}
                      validateFile={validateBOQFile}
                      files={supportingFiles}
                      onFilesChange={handleSupportingFilesChange}
                      icon="folder_open"
                      description={t('requestBOQ.supportingDocsDesc')}
                      helperText={t('fileValidation.boqAllowedTypes')}
                      footerHint={t('fileValidation.maxSupportingFiles', { max: 5 })}
                      disabled={isSubmitting}
                    />
                  </div>

                  <TextAreaField
                    id="boq-additional-requirements"
                    label={t('requestBOQ.additionalRequirements')}
                    name="additional_requirements"
                    placeholder={t('requestBOQ.additionalRequirementsPlaceholder')}
                    value={formData.additional_requirements}
                    onChange={handleChange}
                    rows={4}
                    maxLength={maxRequirementsLength}
                    showCharCount
                    autoGrow
                  />
                </div>
              </div>

              <SubmitBar
                turnstileRef={turnstileRef}
                visible={visible}
                turnstileToken={turnstileToken}
                onTurnstileVerify={(token) => setTurnstileToken(token)}
                onTurnstileExpire={() => setTurnstileToken(null)}
                onTurnstileError={() => setTurnstileToken(null)}
                isSubmitting={isSubmitting}
                isReady={isReady}
                missingCount={missingCount}
                onFocusFirstMissing={handleFocusFirstMissing}
                submitLabel={t('requestBOQ.submitButton')}
                loadingLabel={t('requestBOQ.submitting')}
                onSaveDraft={handleSaveDraft}
                canSaveDraft={canSaveDraft}
                draftSavedAt={draftSavedAt}
                draftStorageError={draftStorageError}
              />
            </form>
          </>
        )}
      </div>
    </div>
  )
}
