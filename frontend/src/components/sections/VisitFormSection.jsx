/**
 * VisitFormSection
 *
 * Site Visit request form using the unified Request design system.
 */
import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import InputField from '../forms/InputField'
import TextAreaField from '../forms/TextAreaField'
import FileUploadField from '../forms/FileUploadField'
import DatePickerField from '../forms/DatePickerField'
import SectionHeader from '../forms/SectionHeader'
import FormStepper from '../forms/FormStepper'
import SubmitBar from '../forms/SubmitBar'
import SuccessState from '../forms/SuccessState'
import DraftBanner from '../forms/DraftBanner'
import EmailSuggestion from '../forms/EmailSuggestion'
import UnknownSubmissionOutcome from '../forms/UnknownSubmissionOutcome'
import { api } from '../../utils/api'
import { isLoggedIn } from '../../utils/auth'
import { useFormSubmit } from '../../hooks/useFormSubmit.js'
import { useFormElapsedTime } from '../../hooks/useFormElapsedTime.js'
import { useRequestDraft } from '../../hooks/useRequestDraft.js'
import { useNotification } from '../../hooks/useNotification.js'
import { getAllowedEgyptianPhoneInput, isValidEgyptianPhoneNumber } from '../../utils/egyptianPhone.js'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const VISIT_MAX_DETAILS = 10000

export default function VisitFormSection({
  visible = true,
  sharedContact = null,
  onSharedContactChange = null,
}) {
  const { t } = useTranslation()
  const { showSuccess, showError } = useNotification()
  const formRef = useRef(null)

  const [formData, setFormData] = useState({
    factory_name: '',
    factory_activity: '',
    name: '',
    phone_number: '',
    whatsapp_number: '',
    email: '',
    address: '',
    details: '',
    preferred_date: '',
  })
  const [sameAsPhone, setSameAsPhone] = useState(true)
  const [timeSlot, setTimeSlot] = useState('') // '' | 'morning' | 'afternoon'
  const [prefilled, setPrefilled] = useState({ name: false, phone_number: false, email: false })

  const [file, setFile] = useState(null)
  const [fileUploadKey, setFileUploadKey] = useState(0)
  const [errors, setErrors] = useState({})
  const [submittedData, setSubmittedData] = useState(null)
  const editedFieldsRef = useRef(new Set())

  const handleRestoreDraft = useCallback((restored) => {
    setFormData((prev) => {
      const next = { ...prev }
      for (const key of [
        'factory_name',
        'factory_activity',
        'name',
        'phone_number',
        'whatsapp_number',
        'email',
        'address',
        'details',
        'preferred_date',
      ]) {
        if (!editedFieldsRef.current.has(key) && restored[key]) {
          next[key] = restored[key]
        }
      }
      return next
    })
    if (!editedFieldsRef.current.has('sameAsPhone') && typeof restored.sameAsPhone === 'boolean') {
      setSameAsPhone(restored.sameAsPhone)
    }
    if (!editedFieldsRef.current.has('timeSlot') && (restored.timeSlot === 'morning' || restored.timeSlot === 'afternoon')) {
      setTimeSlot(restored.timeSlot)
    }
    if (onSharedContactChange) {
      onSharedContactChange({
        ...(restored.name ? { fullName: restored.name } : {}),
        ...(restored.email ? { email: restored.email } : {}),
        ...(restored.phone_number ? { phone: restored.phone_number } : {}),
      })
    }
  }, [onSharedContactChange])

  const draftData = useMemo(() => ({
    factory_name: formData.factory_name,
    factory_activity: formData.factory_activity,
    name: formData.name,
    phone_number: formData.phone_number,
    whatsapp_number: formData.whatsapp_number,
    email: formData.email,
    address: formData.address,
    details: formData.details,
    preferred_date: formData.preferred_date,
    sameAsPhone,
    timeSlot,
  }), [
    formData.factory_name,
    formData.factory_activity,
    formData.name,
    formData.phone_number,
    formData.whatsapp_number,
    formData.email,
    formData.address,
    formData.details,
    formData.preferred_date,
    sameAsPhone,
    timeSlot,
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
    formType: 'visit',
    data: draftData,
    onRestore: handleRestoreDraft,
    enabled: !submittedData,
  })

  const [turnstileToken, setTurnstileToken] = useState(null)
  const turnstileRef = useRef(null)
  const honeypotRef = useRef(null)
  const { getElapsedMs, reset: resetElapsedTime } = useFormElapsedTime({ visible })
  const [unknownOutcome, setUnknownOutcome] = useState(false)

  // Sync shared contact fields when switching between tabs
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
      if (!prev.phone_number && sharedContact.phone) {
        next.phone_number = sharedContact.phone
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
        const parts = (user.name || '').trim().split(/\s+/)
        const resolvedName = parts[0] ? `${parts[0]}${parts[1] ? ` ${parts[1]}` : ''}` : ''
        setFormData((prev) => ({
          ...prev,
          name: resolvedName || prev.name,
          phone_number: user.phone_number || prev.phone_number,
          whatsapp_number: user.whatsapp_number || prev.whatsapp_number,
          email: user.email || prev.email,
        }))
        if (user.whatsapp_number && user.phone_number && user.whatsapp_number !== user.phone_number) {
          setSameAsPhone(false)
        }
        setPrefilled({
          name: Boolean(resolvedName),
          phone_number: Boolean(user.phone_number),
          email: Boolean(user.email),
        })
      })
      .catch(() => {})
  }, [])

  const validateField = (name, value) => {
    const str = String(value ?? '').trim()
    switch (name) {
      case 'factory_name':
      case 'factory_activity':
      case 'name':
        return str.length < 2 ? t('contact.validation.minChars', { n: 2 }) : ''
      case 'email':
        return !str || !EMAIL_REGEX.test(str) ? t('contact.validation.invalidEmail') : ''
      case 'phone_number':
        return !isValidEgyptianPhoneNumber(str) ? t('phone.invalid') : ''
      case 'whatsapp_number':
        return !sameAsPhone && str && !isValidEgyptianPhoneNumber(str) ? t('phone.invalid') : ''
      case 'address':
        return str.length < 5 ? t('contact.validation.minChars', { n: 5 }) : ''
      case 'preferred_date':
        return !str ? t('requestVisit.selectDate', 'Select inspection date') : ''
      case 'details':
        return str.length < 5 ? t('requestQuote.validation.detailsMin', { n: 5 }) : ''
      default:
        return ''
    }
  }

  const validate = () => {
    const e = {}
    const fields = [
      'factory_name',
      'factory_activity',
      'name',
      'phone_number',
      'whatsapp_number',
      'email',
      'address',
      'preferred_date',
      'details',
    ]
    for (const field of fields) {
      const msg = validateField(field, formData[field])
      if (msg) e[field] = msg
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
    const { name } = e.currentTarget
    if (value === null) {
      setErrors((prev) => ({ ...prev, [name]: t('phone.invalid') }))
      return
    }
    editedFieldsRef.current.add(name)
    setFormData((prev) => ({ ...prev, [name]: value }))
    if (name === 'phone_number') {
      onSharedContactChange?.({ phone: value })
    }
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: validateField(name, value) }))
    }
  }

  const handleSameAsPhoneToggle = (checked) => {
    editedFieldsRef.current.add('sameAsPhone')
    setSameAsPhone(checked)
    if (!checked) {
      setFormData((prev) => ({ ...prev, whatsapp_number: '' }))
    }
    setErrors((prev) => ({ ...prev, whatsapp_number: '' }))
  }

  const handleFilesChange = (nextFiles) => {
    setFile(nextFiles[0] || null)
  }

  const resetTurnstile = () => {
    setTurnstileToken(null)
    turnstileRef.current?.reset()
  }

  const { isSubmitting, handleSubmit: submitForm } = useFormSubmit({
    onSubmit: () => {
      setUnknownOutcome(false)
      const payload = new FormData()
      payload.append('factory_name', formData.factory_name)
      payload.append('factory_activity', formData.factory_activity)
      payload.append('name', formData.name)
      payload.append('phone_number', formData.phone_number)
      const resolvedWhatsapp = sameAsPhone ? formData.phone_number : formData.whatsapp_number
      if (resolvedWhatsapp) {
        payload.append('whatsapp_number', resolvedWhatsapp)
      }
      payload.append('email', formData.email)
      payload.append('address', formData.address)
      payload.append('details', formData.details)
      payload.append('preferred_date', formData.preferred_date)
      if (timeSlot) {
        payload.append('preferred_time_slot', timeSlot)
      }
      payload.append('status', 'PENDING')
      if (file instanceof File) {
        payload.append('file', file)
      }
      payload.append('sdc_ref', honeypotRef.current?.value || '')
      return api.sendVisitRequest(payload, turnstileToken, getElapsedMs())
    },
    successMessage: t('notifications.visitSuccess'),
    onSuccess: (result) => {
      setSubmittedData({
        referenceId: result?.data?.id || result?.id || `VST-${Date.now().toString(36).toUpperCase()}`,
        factoryName: formData.factory_name,
        address: formData.address,
        preferredDate: formData.preferred_date,
        timeSlotLabel: timeSlot === 'afternoon'
          ? t('requestVisit.timeSlots.afternoon', 'Afternoon (12:00 – 17:00)')
          : timeSlot === 'morning'
            ? t('requestVisit.timeSlots.morning', 'Morning (09:00 – 12:00)')
            : '',
      })

      clearDraft()
      resetElapsedTime()
      setFormData((prev) => ({
        factory_name: '',
        factory_activity: '',
        name: isLoggedIn() ? prev.name : '',
        phone_number: isLoggedIn() ? prev.phone_number : '',
        whatsapp_number: '',
        email: isLoggedIn() ? prev.email : '',
        address: '',
        details: '',
        preferred_date: '',
      }))
      setSameAsPhone(true)
      setTimeSlot('')
      setFile(null)
      setFileUploadKey((prev) => prev + 1)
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
    const target = formRef.current.querySelector(`[name="${firstKey}"], #visit-${firstKey.replace('_', '-')}`)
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
      factory_name: '',
      factory_activity: '',
      name: prefilled.name ? prev.name : '',
      phone_number: prefilled.phone_number ? prev.phone_number : '',
      whatsapp_number: '',
      email: prefilled.email ? prev.email : '',
      address: '',
      details: '',
      preferred_date: '',
    }))
    setSameAsPhone(true)
    setTimeSlot('')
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
    const el = document.getElementById(`visit-section-${stepId}`)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  // Live section completion states
  const section1Valid =
    formData.factory_name.trim().length >= 2 &&
    formData.factory_activity.trim().length >= 2

  const section2Valid =
    formData.name.trim().length >= 2 &&
    isValidEgyptianPhoneNumber(formData.phone_number) &&
    EMAIL_REGEX.test(formData.email.trim()) &&
    (sameAsPhone || !formData.whatsapp_number || isValidEgyptianPhoneNumber(formData.whatsapp_number))

  const section3Valid =
    formData.address.trim().length >= 5 &&
    Boolean(formData.preferred_date) &&
    formData.details.trim().length >= 5

  const requiredChecks = [
    formData.factory_name.trim().length >= 2,
    formData.factory_activity.trim().length >= 2,
    formData.name.trim().length >= 2,
    isValidEgyptianPhoneNumber(formData.phone_number),
    EMAIL_REGEX.test(formData.email.trim()),
    formData.address.trim().length >= 5,
    Boolean(formData.preferred_date),
    formData.details.trim().length >= 5,
  ]
  const missingCount = requiredChecks.filter((ok) => !ok).length
  const isReady = missingCount === 0 && Boolean(turnstileToken)

  const stepperSteps = [
    { id: 'facility', label: t('requestVisit.step1', 'Facility'), completed: section1Valid, active: !section1Valid },
    { id: 'contact', label: t('requestVisit.step2', 'Contact'), completed: section2Valid, active: section1Valid && !section2Valid },
    { id: 'logistics', label: t('requestVisit.step3', 'Logistics'), completed: section3Valid, active: section1Valid && section2Valid && !section3Valid },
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
            title={t('requestVisit.successTitle', 'Site Visit Requested')}
            responseTime={t('requestVisit.successResponseTime', 'Our field engineering coordinator will confirm your visit window by phone within 24 hours.')}
            summaryItems={[
              { label: t('requestVisit.factoryName'), value: submittedData.factoryName },
              { label: t('requestVisit.physicalAddress'), value: submittedData.address },
              { label: t('requestVisit.preferredDate'), value: submittedData.preferredDate },
              ...(submittedData.timeSlotLabel
                ? [{ label: t('requestVisit.preferredTimeSlot', 'Preferred Time'), value: submittedData.timeSlotLabel }]
                : []),
            ]}
            nextSteps={[
              t('requestPage.nextSteps.visitStep1Title', 'Request received'),
              t('requestPage.nextSteps.visitStep2Title', 'Visit confirmed by phone (within 24h)'),
              t('requestPage.nextSteps.visitStep3Title', 'On-site assessment and report'),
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
            {unknownOutcome && <UnknownSubmissionOutcome requestType="visit" />}

            <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-8">
              <div aria-hidden="true" style={{ position: 'absolute', width: '1px', height: '1px', padding: 0, margin: '-1px', overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0 }}>
                <input ref={honeypotRef} type="text" name="sdc_ref" tabIndex={-1} autoComplete="off" />
              </div>

              {/* ─── Section 01: Facility Information ─────────────────────── */}
              <div id="visit-section-facility" className="scroll-mt-28">
                <SectionHeader
                  number="01"
                  title={t('requestVisit.section1Title')}
                  completed={section1Valid}
                />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <InputField
                    id="visit-factory-name"
                    label={t('requestVisit.factoryName')}
                    placeholder={t('requestVisit.factoryNamePlaceholder')}
                    name="factory_name"
                    value={formData.factory_name}
                    onChange={handleChange}
                    onBlur={handleFieldBlur('factory_name')}
                    required
                    error={errors.factory_name}
                    variant="bordered"
                  />
                  <InputField
                    id="visit-factory-activity"
                    label={t('requestVisit.factoryActivity')}
                    placeholder={t('requestVisit.factoryActivityPlaceholder')}
                    name="factory_activity"
                    value={formData.factory_activity}
                    onChange={handleChange}
                    onBlur={handleFieldBlur('factory_activity')}
                    required
                    error={errors.factory_activity}
                    variant="bordered"
                  />
                </div>
              </div>

              {/* ─── Section 02: Primary Contact ──────────────────────────── */}
              <div id="visit-section-contact" className="scroll-mt-28">
                <SectionHeader
                  number="02"
                  title={t('requestVisit.section2Title')}
                  completed={section2Valid}
                />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
                  <InputField
                    id="visit-name"
                    label={t('requestBOQ.fullName')}
                    placeholder={t('requestVisit.fullNamePlaceholder')}
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    onBlur={handleFieldBlur('name')}
                    helperText={prefilled.name ? t('requestPage.fromAccount', 'From your account') : ''}
                    required
                    error={errors.name}
                    variant="bordered"
                  />
                  <div>
                    <InputField
                      id="visit-email"
                      label={t('requestBOQ.emailAddress')}
                      type="email"
                      dir="ltr"
                      placeholder="name@company.com"
                      name="email"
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
                  <div className="space-y-2.5">
                    <InputField
                      id="visit-phone"
                      label={t('requestBOQ.phoneNumber')}
                      type="tel"
                      inputMode="tel"
                      dir="ltr"
                      prefix={<span className="font-mono text-xs text-slate-600" dir="ltr">EG +20</span>}
                      placeholder="01X XXXX XXXX"
                      name="phone_number"
                      value={formData.phone_number}
                      onChange={handlePhoneChange}
                      onBlur={handleFieldBlur('phone_number')}
                      success={isValidEgyptianPhoneNumber(formData.phone_number)}
                      helperText={
                        prefilled.phone_number
                          ? t('requestPage.fromAccount', 'From your account')
                          : t('requestPage.phoneHint', 'Format: 01X XXXX XXXX or +201XXXXXXXXX')
                      }
                      required
                      error={errors.phone_number}
                      variant="bordered"
                    />
                    <label className="inline-flex items-center gap-2.5 cursor-pointer select-none min-h-[36px]">
                      <input
                        type="checkbox"
                        checked={sameAsPhone}
                        onChange={(e) => handleSameAsPhoneToggle(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-2 focus:ring-primary/30 cursor-pointer"
                      />
                      <span className="text-xs font-medium text-slate-600 font-body">
                        {t('requestVisit.whatsappSameAsPhone', 'WhatsApp number is the same as phone number')}
                      </span>
                    </label>
                  </div>
                  {!sameAsPhone && (
                    <InputField
                      id="visit-whatsapp"
                      label={t('requestVisit.whatsappNumber')}
                      type="tel"
                      inputMode="tel"
                      dir="ltr"
                      prefix={<span className="font-mono text-xs text-slate-600" dir="ltr">EG +20</span>}
                      placeholder="01X XXXX XXXX"
                      name="whatsapp_number"
                      value={formData.whatsapp_number}
                      onChange={handlePhoneChange}
                      onBlur={handleFieldBlur('whatsapp_number')}
                      success={Boolean(formData.whatsapp_number) && isValidEgyptianPhoneNumber(formData.whatsapp_number)}
                      error={errors.whatsapp_number}
                      variant="bordered"
                    />
                  )}
                </div>
              </div>

              {/* ─── Section 03: Visit Logistics & Details ────────────────── */}
              <div id="visit-section-logistics" className="scroll-mt-28">
                <SectionHeader
                  number="03"
                  title={t('requestVisit.section3Title')}
                  completed={section3Valid}
                />
                <div className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <InputField
                      id="visit-address"
                      label={t('requestVisit.physicalAddress')}
                      placeholder={t('requestVisit.physicalAddressPlaceholder')}
                      name="address"
                      value={formData.address}
                      onChange={handleChange}
                      onBlur={handleFieldBlur('address')}
                      helperText={t('requestVisit.addressHint', 'Include city and nearest landmark')}
                      required
                      error={errors.address}
                      variant="bordered"
                    />
                    <DatePickerField
                      id="visit-preferred-date"
                      label={t('requestVisit.preferredDate')}
                      name="preferred_date"
                      value={formData.preferred_date}
                      onChange={handleChange}
                      onBlur={handleFieldBlur('preferred_date')}
                      required
                      error={errors.preferred_date}
                      disabled={isSubmitting}
                    />
                  </div>

                  {/* Preferred time slot selector (optional) */}
                  <div>
                    <span className="block font-headline font-semibold text-xs sm:text-[13px] tracking-wide text-slate-700 mb-2">
                      {t('requestVisit.preferredTimeSlot', 'Preferred Time Slot')}
                      <span className="text-slate-400 font-normal ms-1.5">
                        {t('requestPage.optionalTag', '(optional)')}
                      </span>
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md" role="radiogroup" aria-label={t('requestVisit.preferredTimeSlot', 'Preferred Time Slot')}>
                      {[
                        { id: 'morning', label: t('requestVisit.timeSlots.morning', 'Morning (09:00 – 12:00)') },
                        { id: 'afternoon', label: t('requestVisit.timeSlots.afternoon', 'Afternoon (12:00 – 17:00)') },
                      ].map((slot) => {
                        const active = timeSlot === slot.id
                        return (
                          <button
                            key={slot.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => {
                              editedFieldsRef.current.add('timeSlot')
                              setTimeSlot((prev) => (prev === slot.id ? '' : slot.id))
                            }}
                            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-medium transition-all flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 ${
                              active
                                ? 'border-primary bg-primary text-white font-semibold shadow-sm'
                                : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-white hover:border-slate-300'
                            }`}
                          >
                            {active && (
                              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">check_circle</span>
                            )}
                            <span>{slot.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <TextAreaField
                    id="visit-details"
                    label={t('requestVisit.technicalDetails')}
                    placeholder={t('requestVisit.technicalDetailsPlaceholder')}
                    name="details"
                    value={formData.details}
                    onChange={handleChange}
                    onBlur={handleFieldBlur('details')}
                    rows={4}
                    maxLength={VISIT_MAX_DETAILS}
                    showCharCount
                    autoGrow
                    required
                    error={errors.details}
                  />

                  <FileUploadField
                    key={fileUploadKey}
                    id="visit-file-upload"
                    label={t('requestVisit.fileUpload')}
                    optionalLabel={t('requestPage.optionalTag', '(optional)')}
                    name="file"
                    files={file ? [file] : []}
                    onFilesChange={handleFilesChange}
                    disabled={isSubmitting}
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
                submitLabel={t('requestVisit.submitButton')}
                loadingLabel={t('requestQuote.submitting')}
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
