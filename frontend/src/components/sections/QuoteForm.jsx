import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import InputField from '../forms/InputField'
import TextAreaField from '../forms/TextAreaField'
import FileUploadField from '../forms/FileUploadField'
import SearchableSelect from '../forms/SearchableSelect'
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
import { resolveUiLanguage } from '../../utils/language'
import { buildQuoteDetailsPayload, getMaxQuoteDetailsLength } from '../../utils/quoteDetails.js'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function QuoteForm({
  productId = null,
  visible = true,
  sharedContact = null,
  onSharedContactChange = null,
}) {
  const { t, i18n } = useTranslation()
  const lang = resolveUiLanguage(i18n.language)
  const { showSuccess, showError } = useNotification()
  const formRef = useRef(null)

  const [products, setProducts] = useState([])
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    phone: '',
    email: '',
    product_id: productId || '',
    custom_product_name: '',
    details: '',
    file_url: null,
  })
  const [prefilled, setPrefilled] = useState({ first_name: false, last_name: false, email: false, phone: false })
  const [errors, setErrors] = useState({})
  const [fileUploadKey, setFileUploadKey] = useState(0)
  const [submittedData, setSubmittedData] = useState(null)
  const editedFieldsRef = useRef(new Set())

  const handleRestoreDraft = useCallback((restored) => {
    setFormData((prev) => {
      const next = { ...prev }
      for (const key of ['first_name', 'last_name', 'phone', 'email', 'product_id', 'custom_product_name', 'details']) {
        if (!editedFieldsRef.current.has(key) && restored[key]) {
          next[key] = restored[key]
        }
      }
      return next
    })
    if (onSharedContactChange) {
      const fullName = `${restored.first_name || ''} ${restored.last_name || ''}`.trim()
      onSharedContactChange({
        ...(fullName ? { fullName } : {}),
        ...(restored.email ? { email: restored.email } : {}),
        ...(restored.phone ? { phone: restored.phone } : {}),
      })
    }
  }, [onSharedContactChange])

  const draftData = useMemo(() => ({
    first_name: formData.first_name,
    last_name: formData.last_name,
    phone: formData.phone,
    email: formData.email,
    product_id: formData.product_id,
    custom_product_name: formData.custom_product_name,
    details: formData.details,
  }), [formData.first_name, formData.last_name, formData.phone, formData.email, formData.product_id, formData.custom_product_name, formData.details])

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
    formType: 'quote',
    data: draftData,
    onRestore: handleRestoreDraft,
    enabled: !submittedData,
  })

  const [turnstileToken, setTurnstileToken] = useState(null)
  const turnstileRef = useRef(null)
  const honeypotRef = useRef(null)
  const { getElapsedMs, reset: resetElapsedTime } = useFormElapsedTime({ visible })
  const [unknownOutcome, setUnknownOutcome] = useState(false)

  // Sync shared contact fields when switching between forms
  useEffect(() => {
    if (!sharedContact) return
    setFormData((prev) => {
      const next = { ...prev }
      let changed = false
      if (!prev.email && sharedContact.email) {
        next.email = sharedContact.email
        changed = true
      }
      if (!prev.phone && sharedContact.phone) {
        next.phone = sharedContact.phone
        changed = true
      }
      if (!prev.first_name && sharedContact.fullName) {
        const parts = sharedContact.fullName.trim().split(/\s+/)
        if (parts[0]) {
          next.first_name = parts[0]
          changed = true
        }
        if (!prev.last_name && parts.slice(1).join(' ')) {
          next.last_name = parts.slice(1).join(' ')
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [sharedContact])

  useEffect(() => {
    const fetchProducts = async () => {
      try {
        const data = await api.getProducts()
        setProducts(data || [])
      } catch (error) {
        console.error('Error fetching products:', error)
      }
    }
    fetchProducts()
  }, [])

  useEffect(() => {
    if (!isLoggedIn()) return
    api.getMe()
      .then((user) => {
        if (!user) return
        const parts = (user.name || '').trim().split(/\s+/)
        setFormData((prev) => ({
          ...prev,
          first_name: parts[0] || prev.first_name,
          last_name: parts.slice(1).join(' ') || prev.last_name,
          email: user.email || prev.email,
          phone: user.phone_number || prev.phone,
        }))
        setPrefilled({
          first_name: Boolean(parts[0]),
          last_name: Boolean(parts.slice(1).join(' ')),
          email: Boolean(user.email),
          phone: Boolean(user.phone_number),
        })
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (productId) {
      setFormData((prev) => ({ ...prev, product_id: productId }))
    }
  }, [productId])

  const validateField = (name, value) => {
    const str = String(value ?? '').trim()
    switch (name) {
      case 'first_name':
        return str.length < 2 ? t('contact.validation.minChars', { n: 2 }) : ''
      case 'last_name':
        return str.length < 2 ? t('contact.validation.minChars', { n: 2 }) : ''
      case 'email':
        return !str || !EMAIL_REGEX.test(str) ? t('contact.validation.invalidEmail') : ''
      case 'phone':
        return !isValidEgyptianPhoneNumber(str) ? t('phone.invalid') : ''
      case 'details':
        return str.length < 5 ? t('requestQuote.validation.detailsMin', { n: 5 }) : ''
      default:
        return ''
    }
  }

  const validate = () => {
    const e = {}
    for (const field of ['first_name', 'last_name', 'email', 'phone', 'details']) {
      const msg = validateField(field, formData[field])
      if (msg) e[field] = msg
    }
    return e
  }

  const handleInputChange = (e) => {
    const { name, value } = e.target
    editedFieldsRef.current.add(name)
    setFormData((prev) => {
      const next = { ...prev, [name]: value }
      if (onSharedContactChange && (name === 'email' || name === 'first_name' || name === 'last_name')) {
        onSharedContactChange({
          email: name === 'email' ? value : next.email,
          fullName: `${next.first_name} ${next.last_name}`.trim(),
        })
      }
      return next
    })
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

  const handleFilesChange = (nextFiles) => {
    const nextFile = nextFiles[0] || null
    setFormData((prev) => ({ ...prev, file_url: nextFile }))
  }

  const maxDetailsLength = getMaxQuoteDetailsLength(formData.product_id, formData.custom_product_name)

  const appendScopeHint = (hintText) => {
    editedFieldsRef.current.add('details')
    setFormData((prev) => {
      const current = prev.details || ''
      if (current.toLowerCase().includes(hintText.toLowerCase())) {
        return prev
      }
      const addition = `${hintText}: `
      const next = current.trim() ? `${current}\n${addition}` : addition
      const limit = getMaxQuoteDetailsLength(prev.product_id, prev.custom_product_name)
      return { ...prev, details: next.slice(0, limit) }
    })
  }

  const resetTurnstile = () => {
    setTurnstileToken(null)
    turnstileRef.current?.reset()
  }

  const productOptions = useMemo(
    () => [
      ...products.map((p) => ({
        value: p.id,
        label: lang === 'ar' ? p.name_ar : p.name_en,
      })),
      { value: 'custom', label: t('requestQuote.customProduct') },
    ],
    [products, lang, t]
  )

  const { isSubmitting, handleSubmit: submitForm } = useFormSubmit({
    onSubmit: () => {
      setUnknownOutcome(false)
      const formDataToSend = new FormData()
      formDataToSend.append('first_name', formData.first_name)
      formDataToSend.append('last_name', formData.last_name)
      formDataToSend.append('phone', formData.phone)
      formDataToSend.append('email', formData.email)
      formDataToSend.append(
        'details',
        buildQuoteDetailsPayload(formData.product_id, formData.custom_product_name, formData.details)
      )
      if (formData.product_id && formData.product_id !== 'custom') {
        formDataToSend.append('product_id', formData.product_id)
      } else {
        formDataToSend.append('custom_product_name', formData.custom_product_name || 'Custom Product Request')
      }

      if (formData.file_url instanceof File) {
        formDataToSend.append('file', formData.file_url)
      }
      formDataToSend.append('sdc_ref', honeypotRef.current?.value || '')

      return api.sendQuoteRequest(formDataToSend, turnstileToken, getElapsedMs())
    },
    successMessage: t('notifications.quoteSuccess'),
    onSuccess: (result) => {
      const selectedProductLabel =
        productOptions.find((p) => String(p.value) === String(formData.product_id))?.label ||
        formData.custom_product_name ||
        t('requestQuote.customProduct')

      setSubmittedData({
        referenceId: result?.data?.id || result?.id || `QT-${Date.now().toString(36).toUpperCase()}`,
        productLabel: selectedProductLabel,
        contactName: `${formData.first_name} ${formData.last_name}`.trim(),
        email: formData.email,
        fileName: formData.file_url?.name || '',
      })

      clearDraft()
      resetElapsedTime()
      setFormData((prev) => ({
        ...prev,
        product_id: productId || '',
        custom_product_name: '',
        details: '',
        file_url: null,
      }))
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
    const target = formRef.current.querySelector(`[name="${firstKey}"]`)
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
      showSuccess(t('requestPage.draftSavedToast', 'Draft saved.'))
    } else if (res.error && res.error !== 'EMPTY') {
      showError(t('requestPage.draftStorageFailed', 'Could not save draft in browser storage.'))
    }
  }

  const handleDiscardDraft = () => {
    clearDraft()
    editedFieldsRef.current.clear()
    setFormData((prev) => ({
      first_name: isLoggedIn() && prefilled.first_name ? prev.first_name : '',
      last_name: isLoggedIn() && prefilled.last_name ? prev.last_name : '',
      phone: isLoggedIn() && prefilled.phone ? prev.phone : '',
      email: isLoggedIn() && prefilled.email ? prev.email : '',
      product_id: productId || '',
      custom_product_name: '',
      details: '',
      file_url: null,
    }))
    setErrors({})
  }

  const handleFocusFirstMissing = () => {
    const validationErrors = validate()
    setErrors(validationErrors)
    scrollToFirstError(validationErrors)
  }

  const handleStepClick = (stepId) => {
    const el = formRef.current?.querySelector(`#quote-section-${stepId}`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // Live section completion states
  const section1Valid =
    formData.first_name.trim().length >= 2 &&
    formData.last_name.trim().length >= 2 &&
    EMAIL_REGEX.test(formData.email.trim()) &&
    isValidEgyptianPhoneNumber(formData.phone)

  const section2Valid = formData.details.trim().length >= 5
  const section3Complete = Boolean(formData.file_url)

  const requiredChecks = [
    formData.first_name.trim().length >= 2,
    formData.last_name.trim().length >= 2,
    EMAIL_REGEX.test(formData.email.trim()),
    isValidEgyptianPhoneNumber(formData.phone),
    formData.details.trim().length >= 5,
  ]
  const missingCount = requiredChecks.filter((ok) => !ok).length
  const isReady = missingCount === 0 && Boolean(turnstileToken)

  const stepperSteps = [
    { id: 'contact', label: t('requestQuote.step1', 'Contact'), completed: section1Valid, active: !section1Valid },
    { id: 'project', label: t('requestQuote.step2', 'Project'), completed: section2Valid, active: section1Valid && !section2Valid },
    { id: 'documents', label: t('requestQuote.step3', 'Documents'), completed: section3Complete, optional: true, active: section1Valid && section2Valid },
  ]

  const scopeHints = [
    t('requestQuote.scopeHints.load', 'Load requirements'),
    t('requestQuote.scopeHints.site', 'Site conditions'),
    t('requestQuote.scopeHints.voltage', 'Voltage'),
  ]

  return (
    <section
      className={`lg:col-span-8 bg-white p-4 sm:p-6 lg:p-10 rounded-b-2xl lg:rounded-b-none lg:rounded-e-2xl ${visible ? '' : 'hidden'}`}
      aria-hidden={!visible}
    >
      <div className="max-w-3xl">
        {submittedData ? (
          <SuccessState
            referenceId={submittedData.referenceId}
            title={t('requestQuote.successTitle', 'Quote Request Received')}
            responseTime={t('requestQuote.successResponseTime', 'Our lead engineers will review your specifications and respond within 24 hours.')}
            summaryItems={[
              { label: t('requestBOQ.fullName'), value: submittedData.contactName },
              { label: t('requestBOQ.emailAddress'), value: submittedData.email },
              { label: t('requestQuote.selectProduct'), value: submittedData.productLabel },
              { label: t('requestQuote.fileUpload'), value: submittedData.fileName || t('requestPage.noneAttached', 'None attached') },
            ]}
            nextSteps={[
              t('requestPage.nextSteps.quoteStep1Title', 'Submission received'),
              t('requestPage.nextSteps.quoteStep2Title', 'Engineering review (within 24 hours)'),
              t('requestPage.nextSteps.quoteStep3Title', 'Quote delivered'),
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
            {unknownOutcome && <UnknownSubmissionOutcome requestType="quote" />}

            <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-8">
              <div aria-hidden="true" style={{ position: 'absolute', width: '1px', height: '1px', padding: 0, margin: '-1px', overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0 }}>
                <input ref={honeypotRef} type="text" name="sdc_ref" tabIndex={-1} autoComplete="off" />
              </div>

              {/* ─── Section 01: Contact ──────────────────────────────────── */}
              <div id="quote-section-contact">
                <SectionHeader
                  number="01"
                  title={t('requestQuote.section1Title', 'Contact Information')}
                  completed={section1Valid}
                />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <InputField
                    id="quote-first-name"
                    label={t('requestQuote.firstName')}
                    name="first_name"
                    placeholder={t('requestQuote.firstNamePlaceholder')}
                    value={formData.first_name}
                    onChange={handleInputChange}
                    onBlur={handleFieldBlur('first_name')}
                    helperText={prefilled.first_name ? t('requestPage.fromAccount', 'From your account') : ''}
                    required
                    error={errors.first_name}
                    variant="bordered"
                  />
                  <InputField
                    id="quote-last-name"
                    label={t('requestQuote.lastName')}
                    name="last_name"
                    placeholder={t('requestQuote.lastNamePlaceholder')}
                    value={formData.last_name}
                    onChange={handleInputChange}
                    onBlur={handleFieldBlur('last_name')}
                    helperText={prefilled.last_name ? t('requestPage.fromAccount', 'From your account') : ''}
                    required
                    error={errors.last_name}
                    variant="bordered"
                  />
                  <InputField
                    id="quote-phone"
                    label={t('requestBOQ.phoneNumber')}
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    dir="ltr"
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
                  <div>
                    <InputField
                      id="quote-email"
                      label={t('requestBOQ.emailAddress')}
                      name="email"
                      type="email"
                      dir="ltr"
                      placeholder={t('requestQuote.workEmailPlaceholder')}
                      value={formData.email}
                      onChange={handleInputChange}
                      onBlur={handleFieldBlur('email')}
                      success={EMAIL_REGEX.test(formData.email.trim())}
                      helperText={prefilled.email ? t('requestPage.fromAccount', 'From your account') : ''}
                      required
                      error={errors.email}
                      variant="bordered"
                    />
                    <EmailSuggestion email={formData.email} onSelect={applyEmailSuggestion} />
                  </div>
                </div>
              </div>

              {/* ─── Section 02: Project ──────────────────────────────────── */}
              <div id="quote-section-project">
                <SectionHeader
                  number="02"
                  title={t('requestQuote.section2Title', 'Project Specifications')}
                  completed={section2Valid}
                />
                <div className="space-y-5">
                  <SearchableSelect
                    id="quote-product-select"
                    label={t('requestQuote.selectProduct')}
                    optionalLabel={t('requestPage.optionalTag', '(optional)')}
                    name="product_id"
                    value={formData.product_id}
                    onChange={handleInputChange}
                    options={productOptions}
                    placeholder={t('requestQuote.selectPlaceholder')}
                    searchPlaceholder={t('requestQuote.searchProductPlaceholder', 'Search products or select Custom...')}
                    disabled={isSubmitting}
                  />

                  {formData.product_id === 'custom' && (
                    <InputField
                      id="quote-custom-product"
                      label={t('requestQuote.customProductName')}
                      name="custom_product_name"
                      placeholder={t('requestQuote.customProductPlaceholder')}
                      value={formData.custom_product_name}
                      onChange={handleInputChange}
                      maxLength={100}
                      error={errors.custom_product_name}
                      variant="bordered"
                    />
                  )}

                  <div>
                    <TextAreaField
                      id="quote-details"
                      label={t('requestQuote.projectScope')}
                      name="details"
                      placeholder={t('requestQuote.projectScopePlaceholder')}
                      value={formData.details}
                      onChange={handleInputChange}
                      onBlur={handleFieldBlur('details')}
                      rows={4}
                      maxLength={maxDetailsLength}
                      showCharCount
                      autoGrow
                      required
                      error={errors.details}
                    />
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-400 font-body me-1">
                        {t('requestQuote.includeHint', 'Helpful to include:')}
                      </span>
                      {scopeHints.map((hint) => (
                        <button
                          key={hint}
                          type="button"
                          onClick={() => appendScopeHint(hint)}
                          className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 hover:border-primary/40 hover:bg-primary/5 hover:text-primary transition-colors"
                        >
                          + {hint}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* ─── Section 03: Documents ────────────────────────────────── */}
              <div id="quote-section-documents">
                <SectionHeader
                  number="03"
                  title={t('requestQuote.section3Title', 'Supporting Documents')}
                  completed={section3Complete}
                />
                <FileUploadField
                  key={fileUploadKey}
                  id="quote-file-upload"
                  label={t('requestQuote.fileUpload')}
                  optionalLabel={t('requestPage.optionalTag', '(optional)')}
                  name="file_url"
                  files={formData.file_url ? [formData.file_url] : []}
                  onFilesChange={handleFilesChange}
                  disabled={isSubmitting}
                />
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
                submitLabel={t('requestQuote.submitRequest')}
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
    </section>
  )
}
