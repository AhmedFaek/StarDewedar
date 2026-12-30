import { useState, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { setPageMeta, setJsonLd, removeJsonLd, buildUrl } from '../utils/seo'
import { resolveUiLanguage } from '../utils/language'
import Header from '../components/layout/Header'
import Footer from '../components/layout/Footer'
import InputField from '../components/forms/InputField'
import SubmitButton from '../components/forms/SubmitButton'
import EmailSuggestion from '../components/forms/EmailSuggestion'
import TurnstileRecovery from '../components/forms/TurnstileRecovery'
import PrivacyNotice from '../components/shared/PrivacyNotice'
import UnknownSubmissionOutcome from '../components/forms/UnknownSubmissionOutcome'
import { api } from '../utils/api'
import { isLoggedIn } from '../utils/auth'
import { getApiErrorMessage } from '../utils/apiErrorHandler.js'
import { useNotification } from '../hooks/useNotification.js'
import { useFormSubmit } from '../hooks/useFormSubmit.js'
import { useFormElapsedTime } from '../hooks/useFormElapsedTime.js'
import { getAllowedEgyptianPhoneInput, isValidEgyptianPhoneNumber } from '../utils/egyptianPhone.js'

export default function Contact() {
  const { t, i18n } = useTranslation()
  const lang = resolveUiLanguage(i18n.language)
  const { showSuccess, showError } = useNotification()

  useEffect(() => {
    const isAr = lang === 'ar'
    setPageMeta({
      title: isAr
        ? 'تواصل معنا | ستار ديودار'
        : 'Contact Us | Star Dewedar',
      description: isAr
        ? 'تواصل مع شركة ستار ديودار للاستفسارات الفنية وطلبات عروض الأسعار ومشاريع التوريد. البريد الإلكتروني: info@stardewedar.com | قسم الحسابات: 01003196400 / 01080065750'
        : 'Contact Star Dewedar Co. for technical inquiries, quote requests, and project consultations. Email: info@stardewedar.com | Accounting: +20 100 319 6400 / +20 108 006 5750',
      canonical: buildUrl('/contact'),
      ogType: 'website',
    })

    setJsonLd('contact-page', {
      '@context': 'https://schema.org',
      '@type': 'ContactPage',
      '@id': buildUrl('/contact#webpage'),
      name: isAr ? 'تواصل معنا — ستار ديودار' : 'Contact Us — Star Dewedar',
      url: buildUrl('/contact'),
      publisher: {
        '@id': buildUrl('/#organization'),
      },
    })

    return () => removeJsonLd('contact-page')
  }, [lang])
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone_number: '',
    whatsapp_number: '',
    message: '',
  })
  const [errors, setErrors] = useState({})

  // Turnstile state — null means not yet verified
  const [turnstileToken, setTurnstileToken] = useState(null)
  const turnstileRef = useRef(null)
  const honeypotRef = useRef(null)
  const { getElapsedMs, reset: resetElapsedTime } = useFormElapsedTime()
  const [unknownOutcome, setUnknownOutcome] = useState(false)

  const validate = () => {
    const e = {}
    if (!formData.first_name.trim() || formData.first_name.trim().length < 2)
      e.first_name = t('contact.validation.minChars', { n: 2 })
    if (!formData.last_name.trim() || formData.last_name.trim().length < 2)
      e.last_name = t('contact.validation.minChars', { n: 2 })
    if (!formData.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email))
      e.email = t('contact.validation.invalidEmail')
    if (!isValidEgyptianPhoneNumber(formData.phone_number))
      e.phone_number = t('phone.invalid')
    if (formData.whatsapp_number && !isValidEgyptianPhoneNumber(formData.whatsapp_number))
      e.whatsapp_number = t('phone.invalid')
    if (!formData.message.trim() || formData.message.trim().length < 10)
      e.message = t('contact.validation.minChars', { n: 10 })
    return e
  }

  const mapEmbedUrl = 'https://www.google.com/maps/embed?pb=!1m17!1m12!1m3!1d3423.468205562095!2d30.993738975549045!3d30.78494437456185!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x14f7a7a1c0a60f3d%3A0x1d1f0c3310f5b6e6!2sTanta!5e0!3m2!1sen!2seg!4v1715624000000!5m2!1sen!2seg'
  const directionsUrl = 'https://www.google.com/maps/dir/?api=1&destination=30.784944,30.996333'

  const handleInputChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
    // Clear error for this field on change
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }))
  }

  const applyEmailSuggestion = (email) => {
    setFormData((prev) => ({ ...prev, email }))
    setErrors((prev) => ({ ...prev, email: '' }))
  }

  const handlePhoneChange = (e) => {
    const value = getAllowedEgyptianPhoneInput(e)
    if (value === null) {
      setErrors((prev) => ({ ...prev, [e.currentTarget.name]: t('phone.invalid') }))
      return
    }
    const { name } = e.currentTarget
    setFormData((prev) => ({ ...prev, [name]: value }))
    setErrors((prev) => ({
      ...prev,
      [name]: value && !isValidEgyptianPhoneNumber(value) ? t('phone.invalid') : '',
    }))
  }

  useEffect(() => {
    if (!isLoggedIn()) return
    api.getMe()
      .then((user) => {
        const parts = (user.name || '').split(' ')
        setFormData((prev) => ({
          ...prev,
          first_name: parts[0] || prev.first_name,
          last_name: parts[1] || prev.last_name,
          email: user.email || prev.email,
          phone_number: user.phone_number || prev.phone_number,
          whatsapp_number: user.whatsapp_number || prev.whatsapp_number,
        }))
      })
      .catch(() => {})
  }, [])

  // Reset Turnstile widget (called after success or failure requiring re-verification)
  const resetTurnstile = () => {
    setTurnstileToken(null)
    turnstileRef.current?.reset()
  }

  const { isSubmitting, handleSubmit: submitForm } = useFormSubmit({
    onSubmit: () => {
      setUnknownOutcome(false)
      return api.sendContactMessage({
        ...formData,
        sdc_ref: honeypotRef.current?.value || '',
      }, turnstileToken, getElapsedMs())
    },
    successMessage: t('notifications.contactSuccess'),
    onSuccess: () => {
      resetElapsedTime()
      setErrors({})
      // Only clear the message field — preserve the user's pre-filled personal details
      setFormData((prev) => ({
        ...prev,
        message: '',
      }))
      // Reset Turnstile so a fresh token is required for any subsequent submission
      resetTurnstile()
    },
    onError: (error) => {
      if (['FORM_TIMING_MISSING', 'FORM_TOO_FAST'].includes(error?.code || error?.data?.code)) {
        return false
      }
      // Reset Turnstile on failure so the user must re-verify before retrying
      resetTurnstile()
      // Try to map server-side field errors back to the form
      const serverErrors = error?.errors
      if (Array.isArray(serverErrors) && serverErrors.length > 0) {
        const mapped = {}
        serverErrors.forEach(({ field, message }) => {
          if (field) mapped[field] = message
        })
        if (Object.keys(mapped).length > 0) {
          setErrors(mapped)
          return true // suppress default toast — field-level errors are shown inline
        }
      }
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
    await submitForm()
  }

  const contactInfo = {
    addresses: [
      { label: t('contact.officeAddress'), text: t('contact.officeAddressText'), icon: 'location_on' },
      { label: t('contact.factoryAddress'), text: t('contact.factoryAddressText'), icon: 'factory' },
      { label: t('contact.storeAddress'), text: t('contact.storeAddressText'), icon: 'store' },
    ],
  }

  const accountants = [
    {
      name: t('contact.accountant1Name'),
      phones: [
        { display: '+20 100 319 6400', tel: '+201003196400' },
        { display: '+20 100 987 3999', tel: '+201009873999' },
      ],
    },
    {
      name: t('contact.accountant2Name'),
      phones: [
        { display: '+20 108 006 5750', tel: '+201080065750' },
      ],
    },
  ]

  // Submit is allowed only when Turnstile has been verified
  const isSubmitDisabled = isSubmitting || !turnstileToken

  return (
    <div className="min-h-screen flex flex-col bg-surface">
      <Header />
      <main className="pt-32">
        <section className="px-4 sm:px-8 md:px-16 py-20 bg-[#f2f4f7]">
          <div className="max-w-7xl mx-auto">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-end">
              <div>
                <span className="inline-block px-3 py-1 bg-primary text-white text-[10px] font-bold tracking-[0.2em] uppercase mb-6">
                  {t('contact.badge')}
                </span>
                <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-headline font-black tracking-tight leading-tight text-on-surface uppercase">
                  {t('contact.heroTitle1')}<br />{t('contact.heroTitle2')}
                </h1>
              </div>
              <div className="pb-2">
                <p className="text-sm sm:text-base lg:text-lg text-secondary max-w-md leading-relaxed">{t('contact.heroDesc')}</p>
              </div>
            </div>
          </div>
        </section>

        <section className="px-4 sm:px-8 md:px-16 py-24">
          <div className="max-w-7xl mx-auto">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 border-t border-outline-variant/15">
              <div className="lg:col-span-7 py-16 lg:pe-20 lg:border-e border-outline-variant/15">
                <h2 className="text-3xl font-headline font-bold uppercase tracking-tight mb-12 text-on-surface">
                  {t('contact.formTitle')}
                </h2>
                {unknownOutcome && <UnknownSubmissionOutcome requestType="contact" />}
                <form onSubmit={handleSubmit} className="space-y-8">
                  <div aria-hidden="true" style={{ position: 'absolute', width: '1px', height: '1px', padding: 0, margin: '-1px', overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0 }}>
                    <input ref={honeypotRef} type="text" name="sdc_ref" tabIndex={-1} autoComplete="off" />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <InputField label={t('contact.firstName')} name="first_name" placeholder={t('contact.firstNamePlaceholder')} value={formData.first_name} onChange={handleInputChange} required error={errors.first_name} />
                    <InputField label={t('contact.lastName')} name="last_name" placeholder={t('contact.lastNamePlaceholder')} value={formData.last_name} onChange={handleInputChange} required error={errors.last_name} />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div>
                      <InputField label={t('contact.workEmail')} name="email" type="email" placeholder={t('contact.workEmailPlaceholder')} value={formData.email} onChange={handleInputChange} required error={errors.email} />
                      <EmailSuggestion email={formData.email} onSelect={applyEmailSuggestion} />
                    </div>
                    <InputField label={t('contact.phoneNumber')} name="phone_number" type="tel" inputMode="tel" dir="ltr" placeholder="01X XXXX XXXX / +201XXXXXXXXX" value={formData.phone_number} onChange={handlePhoneChange} required error={errors.phone_number} />
                  </div>
                  <InputField
                    label={(
                      <span className="flex items-center gap-1.5">
                        <svg viewBox="0 0 24 24" className="w-3 h-3 fill-[#25D366] shrink-0" xmlns="http://www.w3.org/2000/svg">
                          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                        </svg>
                        {t('contact.whatsappNumber')}
                      </span>
                    )}
                    name="whatsapp_number"
                    type="tel"
                    inputMode="tel"
                    dir="ltr"
                    placeholder="01X XXXX XXXX / +201XXXXXXXXX"
                    value={formData.whatsapp_number}
                    onChange={handlePhoneChange}
                    error={errors.whatsapp_number}
                    className="focus:border-[#25D366]"
                  />
                  <div className="space-y-2">
                    <label className="block text-[12px] font-bold tracking-widest text-outline uppercase">
                      {t('contact.detailedBrief')}
                      <span className="text-red-500 ms-0.5">*</span>
                    </label>
                    <textarea
                      name="message"
                      placeholder={t('contact.briefPlaceholder')}
                      value={formData.message}
                      onChange={(e) => {
                        handleInputChange(e)
                        if (errors.message) setErrors((prev) => ({ ...prev, message: '' }))
                      }}
                      rows={4}
                      className={`w-full bg-surface-container-low border-0 border-b-2 focus:ring-0 px-0 py-3 text-on-surface transition-colors font-body resize-none ${
                        errors.message
                          ? 'border-red-500 focus:border-red-500'
                          : 'border-outline-variant focus:border-tertiary'
                      }`}
                      required
                    />
                    {errors.message && (
                      <span className="text-[11px] text-red-500 font-label">{errors.message}</span>
                    )}
                  </div>

                  {/* Cloudflare Turnstile — must be completed before submitting */}
                  <div className="space-y-2">
                    <p className="font-label font-bold uppercase text-[10px] sm:text-[12px] tracking-[0.15em] rtl:tracking-normal rtl:normal-case text-secondary">
                      {t('turnstile.verifyPrompt')}
                    </p>
                    <TurnstileRecovery
                      ref={turnstileRef}
                      onVerify={(token) => setTurnstileToken(token)}
                      onExpire={() => setTurnstileToken(null)}
                      onError={() => setTurnstileToken(null)}
                    />
                  </div>

                  <SubmitButton
                    loading={isSubmitting}
                    loadingText={t('contact.transmitting')}
                    disabled={isSubmitDisabled}
                    className="bg-primary text-white px-12 py-5 font-headline font-bold uppercase text-sm tracking-widest hover:brightness-110 transition-all disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center"
                  >
                    {t('contact.transmitInquiry')}
                  </SubmitButton>
                  <PrivacyNotice />
                </form>
              </div>

              <div className="lg:col-span-5 py-16 lg:ps-20 flex flex-col space-y-12">
                <div className="space-y-8">
                  <h3 className="text-[11px] font-bold tracking-[0.3em] uppercase text-tertiary">{t('contact.locations')}</h3>
                  {contactInfo.addresses.map((item, idx) => (
                    <div key={idx} className="flex gap-5 group">
                      <span className="material-symbols-outlined text-outline group-hover:text-primary transition-colors">{item.icon}</span>
                      <div>
                        <h4 className="text-[12px] font-bold uppercase tracking-wider text-outline mb-1">{item.label}</h4>
                        <p className="text-lg font-headline font-bold text-on-surface leading-tight">{item.text}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="space-y-8 pt-8 border-t border-outline-variant/15">
                  <h3 className="text-[11px] font-bold tracking-[0.3em] uppercase text-tertiary">{t('contact.directLines')}</h3>

                  {/* Accounting Department */}
                  <div className="flex gap-5 group items-start">
                    <span className="material-symbols-outlined text-outline group-hover:text-primary transition-colors mt-0.5">call</span>
                    <div className="flex-1">
                      <h4 className="text-[12px] font-bold uppercase tracking-wider text-outline mb-2">
                        {t('contact.accountingDept')}
                      </h4>
                      <div className="space-y-4">
                        {accountants.map((acc, idx) => (
                          <div key={idx} className="space-y-1">
                            <p className="text-sm font-headline font-bold text-on-surface">
                              {acc.name}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                              {acc.phones.map((phone, pIdx) => (
                                <span key={pIdx} className="inline-flex items-center gap-3">
                                  {pIdx > 0 && (
                                    <span className="text-outline-variant/50 hidden sm:inline" aria-hidden="true">•</span>
                                  )}
                                  <a
                                    href={`tel:${phone.tel}`}
                                    dir="ltr"
                                    className="text-base font-body font-semibold text-primary hover:text-tertiary transition-colors"
                                  >
                                    {phone.display}
                                  </a>
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Email */}
                  <div className="flex items-center gap-5 group">
                    <span className="material-symbols-outlined text-outline group-hover:text-primary transition-colors">mail</span>
                    <div>
                      <h4 className="text-[12px] font-bold uppercase tracking-wider text-outline mb-0.5">{t('contact.emailLabel')}</h4>
                      <a
                        href={`mailto:${t('contact.emailText')}`}
                        className="text-xl font-body font-semibold text-primary hover:text-tertiary transition-colors"
                      >
                        {t('contact.emailText')}
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="relative w-full h-[500px] bg-surface-container-high border-t border-outline-variant/15 overflow-hidden">
          <div className="absolute top-8 left-4 sm:left-8 md:left-16 z-10">
            <div className="bg-white/95 backdrop-blur-md p-6 shadow-2xl border border-outline-variant/50 max-w-sm">
              <h3 className="text-on-surface font-headline font-black text-xl mb-2 uppercase">{t('contact.visitOffice')}</h3>
              <p className="text-on-surface-variant text-[9px] font-label tracking-widest uppercase mb-6">{t('contact.coordinates')}</p>
              <a href={directionsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-3 bg-primary text-white px-6 py-3 text-[10px] font-bold uppercase tracking-[0.2em] hover:bg-primary-dark transition-all">
                {t('contact.getDirections')}
                <span className="material-symbols-outlined text-sm">navigation</span>
              </a>
            </div>
          </div>
          <iframe
            title="Star Dewedar Location"
            src={mapEmbedUrl}
            width="100%"
            height="100%"
            style={{ border: 0, filter: 'grayscale(1) contrast(1.1) opacity(0.8)' }}
            className="hover:grayscale-0 transition-all duration-1000"
            allowFullScreen=""
            loading="lazy"
          />
        </section>
      </main>
      <Footer />
    </div>
  )
}
