import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getUser } from '../utils/auth'
import {
  clearRequestDraft,
  hasDraftContent,
  isGuestUserId,
  loadRequestDraft,
  sanitizeDraftData,
  saveRequestDraft,
} from '../utils/requestDrafts'

const AUTOSAVE_DELAY_MS = 1000

export function useRequestDraft({ formType, data, onRestore, enabled = true }) {
  const userId = useMemo(() => getUser()?.id || 'guest', [])
  const isGuest = useMemo(() => isGuestUserId(userId), [userId])
  const serialized = useMemo(() => JSON.stringify(sanitizeDraftData(data, { isGuest })), [data, isGuest])
  const isEmpty = useMemo(() => !hasDraftContent(data, { isGuest }), [data, isGuest])

  const lastSavedSerializedRef = useRef('')
  const hasRestoredRef = useRef(false)
  const initialMountRef = useRef(true)

  const [savedAt, setSavedAt] = useState(null)
  const [restoredAt, setRestoredAt] = useState(null)
  const [showRestoreBanner, setShowRestoreBanner] = useState(false)
  const [storageError, setStorageError] = useState('')
  const [isDirtySinceSave, setIsDirtySinceSave] = useState(false)

  // Restore once on mount if a valid non-expired draft exists
  useEffect(() => {
    if (!enabled || hasRestoredRef.current) return
    hasRestoredRef.current = true

    const existing = loadRequestDraft(formType, { userId })
    if (existing && hasDraftContent(existing.data)) {
      lastSavedSerializedRef.current = JSON.stringify(existing.data)
      setSavedAt(existing.savedAt)
      setRestoredAt(existing.savedAt)
      setShowRestoreBanner(true)
      setIsDirtySinceSave(false)
      onRestore?.(existing.data)
    }
  }, [enabled, formType, userId, onRestore])

  // Track unsaved changes & debounced 1s auto-save
  useEffect(() => {
    if (!enabled) return undefined

    if (initialMountRef.current) {
      initialMountRef.current = false
      return undefined
    }

    if (isEmpty) {
      setIsDirtySinceSave(false)
      return undefined
    }

    if (serialized === lastSavedSerializedRef.current) {
      setIsDirtySinceSave(false)
      return undefined
    }

    setIsDirtySinceSave(true)

    const timer = window.setTimeout(() => {
      const result = saveRequestDraft(formType, data, { userId })
      if (result.ok) {
        lastSavedSerializedRef.current = serialized
        setSavedAt(result.savedAt)
        setStorageError('')
        setIsDirtySinceSave(false)
      } else {
        setStorageError(result.error || 'STORAGE_ERROR')
      }
    }, AUTOSAVE_DELAY_MS)

    return () => window.clearTimeout(timer)
  }, [enabled, formType, userId, data, serialized, isEmpty])

  // Warn on beforeunload ONLY when there are unsaved changes AND no draft saved yet
  useEffect(() => {
    if (!isDirtySinceSave || savedAt) return undefined

    const handleBeforeUnload = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [isDirtySinceSave, savedAt])

  const saveDraftNow = useCallback(() => {
    if (isEmpty) return { ok: false, error: 'EMPTY' }
    const result = saveRequestDraft(formType, data, { userId })
    if (result.ok) {
      lastSavedSerializedRef.current = serialized
      setSavedAt(result.savedAt)
      setStorageError('')
      setIsDirtySinceSave(false)
    } else {
      setStorageError(result.error || 'STORAGE_ERROR')
    }
    return result
  }, [formType, data, userId, serialized, isEmpty])

  const clearDraft = useCallback(() => {
    clearRequestDraft(formType, { userId })
    lastSavedSerializedRef.current = ''
    setSavedAt(null)
    setRestoredAt(null)
    setShowRestoreBanner(false)
    setStorageError('')
    setIsDirtySinceSave(false)
  }, [formType, userId])

  const dismissRestoreBanner = useCallback(() => {
    setShowRestoreBanner(false)
  }, [])

  const canSaveDraft = !isEmpty && (isDirtySinceSave || !savedAt)

  return {
    savedAt,
    restoredAt,
    showRestoreBanner,
    storageError,
    canSaveDraft,
    saveDraftNow,
    clearDraft,
    dismissRestoreBanner,
  }
}

export default useRequestDraft

