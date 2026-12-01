/**
 * BOQFormSection
 *
 * BOQ (Bill of Quantities) request form. Uses the same design tokens,
 * component library, Turnstile implementation, and useFormSubmit hook
 * as the existing Visit and Quote forms.
 *
 * Props:
 *   visible (boolean) — when false the form is hidden but NOT unmounted,
 *                        so state is preserved when switching request types.
 */
import { useState, useRef, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import InputField from '../forms/InputField'
import SelectField from '../forms/SelectField'
import TextAreaField from '../forms/TextAreaField'
import FileUploadField from '../forms/FileUploadField'
import SubmitButton from '../forms/SubmitButton'
import EmailSuggestion from '../forms/EmailSuggestion'
import TurnstileRecovery from '../forms/TurnstileRecovery'
import PrivacyNotice from '../shared/PrivacyNotice'
import UnknownSubmissionOutcome from '../forms/UnknownSubmissionOutcome'
import Icon from '../shared/Icon'
import { api } from '../../utils/api'
import { isLoggedIn } from '../../utils/auth'
import { validateBOQFile } from '../../utils/fileValidation'
import { useFormSubmit } from '../../hooks/useFormSubmit.js'
import { useFormElapsedTime } from '../../hooks/useFormElapsedTime.js'
import { getAllowedEgyptianPhoneInput, isValidEgyptianPhoneNumber } from '../../utils/egyptianPhone.js'

// BOQ-specific file types shown to the user
const BOQ_ACCEPT = '.pdf,.xls,.xlsx,.csv'

export default function BOQFormSection({ visible = true }) {
  const { t } = useTranslation()

  const [formData, setFormData] = useState({
    name: '',
    company_name: '',
    email: '',
    phone: '',
    project_name: '',
    project_location: '',
    project_type: '',
    additional_requirements: '',
  })

  const [boqFile, setBoqFile] = useState(null)
  const [supportingFiles, setSupportingFiles] = useState([])

  const [errors, setErrors] = useState({})

  // File upload key for resetting inputs after success
  const [boqUploadKey, setBoqUploadKey] = useState(0)
  const [supportingUploadKey, setSupportingUploadKey] = useState(0)

  const [turnstileToken, setTurnstileToken] = useState(null)
  const turnstileRef = useRef(null)
  const honeypotRef = useRef(null)
  const { getElapsedMs, reset: resetElapsedTime } = useFormElapsedTime({ visible })
  const [unknownOutcome, setUnknownOutcome] = useState(false)

  // ── Fetch logged-in user profile to prefill contact information ────────────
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
      })
      .catch(() => {})
  }, [])

  // ── Validation ─────────────────────────────────────────────────────────────

  const validate = () => {
    const e = {}
    if (!formData.name.trim() || formData.name.trim().length < 2)
      e.name = t('requestBOQ.validation.nameRequired')
    if (!formData.company_name.trim() || formData.company_name.trim().length < 2)
      e.company_name = t('requestBOQ.validation.companyRequired')
    if (!formData.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email))
      e.email = t('requestBOQ.validation.emailInvalid')
    if (!isValidEgyptianPhoneNumber(formData.phone))
      e.phone = t('phone.invalid')
    if (!formData.project_name.trim() || formData.project_name.trim().length < 2)
      e.project_name = t('requestBOQ.validation.projectNameRequired')
    if (!formData.project_location.trim() || formData.project_location.trim().length < 2)
      e.project_location = t('requestBOQ.validation.projectLocationRequired')
    if (!formData.project_type)
      e.project_type = t('requestBOQ.validation.projectTypeRequired')
    if (!boqFile)
      e.boq_file = t('requestBOQ.validation.boqFileRequired')
    return e
  }

  // ── Handlers ───────────────────────────────────────────────────────────────

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }))
  }

  const applyEmailSuggestion = (email) => {
    setFormData((prev) => ({ ...prev, email }))
    setErrors((prev) => ({ ...prev, email: '' }))
  }

  const handlePhoneChange = (e) => {
    const value = getAllowedEgyptianPhoneInput(e)
    if (value === null) {
      setErrors((prev) => ({ ...prev, phone: t('phone.invalid') }))
      return
    }
    setFormData((prev) => ({ ...prev, phone: value }))
    setErrors((prev) => ({
      ...prev,
      phone: value && !isValidEgyptianPhoneNumber(value) ? t('phone.invalid') : '',
    }))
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

      // Customer info
      payload.append('name', formData.name)
      payload.append('company_name', formData.company_name)
      payload.append('email', formData.email)
      payload.append('phone', formData.phone)

      // Project info
      payload.append('project_name', formData.project_name)
      payload.append('project_location', formData.project_location)
      payload.append('project_type', formData.project_type)

      if (formData.additional_requirements) {
        payload.append('additional_requirements', formData.additional_requirements)
      }

      // Files
      payload.append('boq_file', boqFile)
      supportingFiles.forEach((file) => {
        payload.append('supporting_docs', file)
      })
      payload.append('sdc_ref', honeypotRef.current?.value || '')

      return api.sendBOQRequest(payload, turnstileToken, getElapsedMs())
    },
    successMessage: t('requestBOQ.successMsg'),
    onSuccess: () => {
      resetElapsedTime()
      setFormData((prev) => ({
        name: isLoggedIn() ? prev.name : '',
        company_name: isLoggedIn() ? prev.company_name : '',
        email: isLoggedIn() ? prev.email : '',
        phone: isLoggedIn() ? prev.phone : '',
        project_name: '',
        project_location: '',
        project_type: '',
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

  const handleSubmit = async (e) => {
    e.preventDefault()
    const validationErrors = validate()
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors)
      return
    }
    setErrors({})
    await submitForm()
  }

  const projectTypeOptions = [
    { value: 'industrial',      label: t('requestBOQ.projectTypes.industrial') },
    { value: 'commercial',      label: t('requestBOQ.projectTypes.commercial') },
    { value: 'residential',     label: t('requestBOQ.projectTypes.residential') },
    { value: 'infrastructure',  label: t('requestBOQ.projectTypes.infrastructure') },
    { value: 'electrical',      label: t('requestBOQ.projectTypes.electrical') },
    { value: 'other',           label: t('requestBOQ.projectTypes.other') },
  ]

  const isSubmitDisabled = isSubmitting || !turnstileToken

  return (
    <div className={`lg:col-span-8 ${visible ? '' : 'hidden'}`} aria-hidden={!visible}>
      <div className="bg-white p-6 sm:p-8 lg:p-10">
        {unknownOutcome && <UnknownSubmissionOutcome requestType="boq" />}
        <form onSubmit={handleSubmit} className="space-y-6 sm:space-y-7 max-w-3xl">
          <div aria-hidden="true" style={{ position: 'absolute', width: '1px', height: '1px', padding: 0, margin: '-1px', overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0 }}>
            <input ref={honeypotRef} type="text" name="sdc_ref" tabIndex={-1} autoComplete="off" />
          </div>

          {/* ─── Section 1: Customer Information ─────────────────────────── */}
          <div>
            <div className="flex items-center gap-2.5 mb-4 pb-2 border-b border-slate-100">
              <span className="w-6 h-6 rounded-lg bg-primary/10 text-primary font-headline text-xs font-bold flex items-center justify-center">
                01
              </span>
              <h3 className="font-headline text-xs sm:text-sm font-bold uppercase tracking-wider text-deep-blue">
                {t('requestBOQ.section1Title')}
              </h3>
            </div>
            <div className="grid sm:grid-cols-2 gap-4 sm:gap-5">
              <InputField
                label={t('requestBOQ.fullName')}
                name="name"
                value={formData.name}
                onChange={handleChange}
                required
                error={errors.name}
                variant="bordered"
              />
              <InputField
                label={t('requestBOQ.companyName')}
                name="company_name"
                value={formData.company_name}
                onChange={handleChange}
                required
                error={errors.company_name}
                variant="bordered"
              />
              <div>
                <InputField
                  label={t('requestBOQ.emailAddress')}
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  required
                  error={errors.email}
                  variant="bordered"
                />
                <EmailSuggestion email={formData.email} onSelect={applyEmailSuggestion} />
              </div>
              <InputField
                label={t('requestBOQ.phoneNumber')}
                type="tel"
                inputMode="tel"
                dir="ltr"
                name="phone"
                value={formData.phone}
                onChange={handlePhoneChange}
                required
                error={errors.phone}
                variant="bordered"
              />
            </div>
          </div>

          {/* ─── Section 2: Project Information ──────────────────────────── */}
          <div>
            <div className="flex items-center gap-2.5 mb-4 pb-2 border-b border-slate-100">
              <span className="w-6 h-6 rounded-lg bg-primary/10 text-primary font-headline text-xs font-bold flex items-center justify-center">
                02
              </span>
              <h3 className="font-headline text-xs sm:text-sm font-bold uppercase tracking-wider text-deep-blue">
                {t('requestBOQ.section2Title')}
              </h3>
            </div>
            <div className="grid sm:grid-cols-2 gap-4 sm:gap-5">
              <InputField
                label={t('requestBOQ.projectName')}
                name="project_name"
                value={formData.project_name}
                onChange={handleChange}
                required
                error={errors.project_name}
                variant="bordered"
              />
              <InputField
                label={t('requestBOQ.projectLocation')}
                name="project_location"
                value={formData.project_location}
                onChange={handleChange}
                required
                error={errors.project_location}
                variant="bordered"
              />
              <div className="sm:col-span-2">
                <SelectField
                  label={t('requestBOQ.projectType')}
                  name="project_type"
                  value={formData.project_type}
                  onChange={handleChange}
                  options={projectTypeOptions}
                  placeholder={t('requestBOQ.projectTypePlaceholder')}
                  error={errors.project_type}
                />
              </div>
            </div>
          </div>

          {/* ─── Section 3: BOQ & Supporting Documents ────────────────────── */}
          <div>
            <div className="flex items-center gap-2.5 mb-4 pb-2 border-b border-slate-100">
              <span className="w-6 h-6 rounded-lg bg-primary/10 text-primary font-headline text-xs font-bold flex items-center justify-center">
                03
              </span>
              <h3 className="font-headline text-xs sm:text-sm font-bold uppercase tracking-wider text-deep-blue">
                {t('requestBOQ.section3Title')}
              </h3>
            </div>
            <div className="space-y-4 sm:space-y-5">
              {/* Dual-column File Upload Zone */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                {/* BOQ File — Required */}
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

                {/* Supporting Documents — Optional */}
                <FileUploadField
                  key={supportingUploadKey}
                  id="boq-supporting-docs"
                  label={t('requestBOQ.supportingDocs')}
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

              {/* Additional Requirements */}
              <TextAreaField
                label={t('requestBOQ.additionalRequirements')}
                name="additional_requirements"
                placeholder={t('requestBOQ.additionalRequirementsPlaceholder')}
                value={formData.additional_requirements}
                onChange={handleChange}
                rows={3}
              />
            </div>
          </div>

          {/* ─── Turnstile + Submit ───────────────────────────────────────── */}
          <div className="pt-2 space-y-4">
            <div className="space-y-1.5">
              <p className="font-headline font-bold uppercase text-[11px] sm:text-xs tracking-wider text-slate-600">
                {t('turnstile.verifyPrompt')}
              </p>
              <TurnstileRecovery
                ref={turnstileRef}
                visible={visible}
                onVerify={(token) => setTurnstileToken(token)}
                onExpire={() => setTurnstileToken(null)}
                onError={() => setTurnstileToken(null)}
              />
            </div>

            <div className="pt-2">
              <SubmitButton
                loading={isSubmitting}
                loadingText={t('requestBOQ.submitting')}
                disabled={isSubmitDisabled}
                className="w-full sm:w-auto h-11 sm:h-12 px-7 sm:px-8 rounded-xl bg-primary hover:bg-primary-dark text-white font-headline font-bold uppercase tracking-wider text-xs sm:text-sm shadow-sm hover:shadow-md transition-all active:scale-[0.99] flex items-center justify-center gap-2.5 group disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span>{t('requestBOQ.submitButton')}</span>
                <Icon icon="arrow_forward" className="text-base transition-transform rtl:rotate-180 group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
              </SubmitButton>
            </div>
            <PrivacyNotice />
          </div>
        </form>
      </div>
    </div>
  )
}
