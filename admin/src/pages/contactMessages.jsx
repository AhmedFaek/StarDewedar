// ─── contactMessages.jsx ─────────────────────────────────────────────────────
import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../components'
import { Pagination } from '../components/ui/Pagination'
import { formatDate } from '../utils/helpers'
import { getAllMessages } from '../services/contactService'

export default function ContactMessagesPage() {
  const { t } = useTranslation()
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedMsg, setSelectedMsg] = useState(null)
  const [currentPage, setCurrentPage] = useState(1)

  useEffect(() => {
    const fetchMessages = async () => {
      try {
        setLoading(true)
        const data = await getAllMessages()
        setMessages(data || [])
      } catch (error) {
        console.error('Failed to load messages:', error)
      } finally {
        setLoading(false)
      }
    }
    fetchMessages()
  }, [])

  const itemsPerPage = 4
  const totalPages = Math.ceil(messages.length / itemsPerPage)
  const startIdx = (currentPage - 1) * itemsPerPage
  const displayedData = messages.slice(startIdx, startIdx + itemsPerPage)

  return (
    <div className="max-w-full relative">
      <div className="mb-8 sm:mb-10 lg:mb-12">
        <span className="text-tertiary admin-meta-text uppercase mb-2 block">{t('inbox.subtitle')}</span>
        <h2 className="admin-page-title text-on-surface">{t('inbox.title')}<span className="text-on-surface">.</span></h2>
      </div>

      <div className="bg-surface-container-lowest border border-surface-variant overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container-low border-b border-surface-variant">
                <th className="px-8 py-5 admin-table-th text-secondary">{t('inbox.table.sender')}</th>
                <th className="px-8 py-5 admin-table-th text-secondary">{t('inbox.table.preview')}</th>
                <th className="px-8 py-5 admin-table-th text-secondary">{t('inbox.table.received')}</th>
                <th className="px-8 py-5 admin-table-th text-secondary text-right">{t('inbox.table.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-variant">
              {loading ? (
                <tr><td colSpan="4" className="p-10 text-center text-secondary font-semibold">{t('common.loading')}</td></tr>
              ) : messages.length === 0 ? (
                <tr><td colSpan="4" className="p-10 text-center text-secondary font-semibold">{t('inbox.no_messages')}</td></tr>
              ) : (
                displayedData.map((msg) => (
                  <tr key={msg.id} className="hover:bg-surface-container-low transition-colors group">
                    <td className="px-8 py-6">
                      <span className="block font-semibold text-on-surface admin-body-text">{msg.first_name} {msg.last_name}</span>
                      <span className="admin-card-desc font-mono text-slate-400">{msg.email}</span>
                    </td>
                    <td className="px-8 py-6 max-w-md"><p className="admin-body-text text-secondary truncate">{msg.message}</p></td>
                    <td className="px-8 py-6 admin-body-text text-secondary">{msg.created_at ? formatDate(msg.created_at) : '—'}</td>
                    <td className="px-8 py-6 text-right">
                      <button onClick={() => setSelectedMsg(msg)} className="row-actions bg-primary text-white p-2 rounded hover:bg-tertiary transition-colors" aria-label={t('inbox.table.actions')}>
                        <span className="material-symbols-outlined text-base">mail</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={setCurrentPage} totalDisplayed={displayedData.length} totalItems={messages.length} variant="table" />
      </div>

      {selectedMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto border border-surface-variant bg-surface-container-lowest shadow-2xl">
            <div className="flex items-center justify-between border-b border-surface-variant bg-surface-container-low px-4 py-4 sm:px-6 sm:py-5 lg:px-8 lg:py-6">
              <div>
                <h3 className="admin-modal-title text-on-surface uppercase">{t('inbox.modal.title')}</h3>
                <p className="admin-meta-sub font-mono text-slate-400 uppercase tracking-widest">{t('inbox.modal.received')}: {selectedMsg.created_at ? formatDate(selectedMsg.created_at) : '—'}</p>
              </div>
              <button onClick={() => setSelectedMsg(null)} className="text-secondary hover:text-primary"><span className="material-symbols-outlined">close</span></button>
            </div>
            <div className="space-y-6 p-4 sm:p-6 lg:p-8">
              <div className="grid grid-cols-1 gap-4 border-b border-surface-variant pb-6 sm:grid-cols-2">
                <div>
                  <label className="admin-form-label text-tertiary block mb-1">{t('inbox.modal.from_label')}</label>
                  <p className="font-semibold text-on-surface admin-body-text">{selectedMsg.first_name} {selectedMsg.last_name}</p>
                  <p className="admin-body-text text-secondary">{selectedMsg.email}</p>
                </div>
                <div>
                  <label className="admin-form-label text-tertiary block mb-1">{t('inbox.modal.lines_label')}</label>
                  <p className="admin-card-label text-primary uppercase">{t('inbox.modal.phone')}: {selectedMsg.phone_number || t('inbox.modal.na')}</p>
                  <p className="admin-card-label text-primary uppercase">{t('inbox.modal.whatsapp')}: {selectedMsg.whatsapp_number || t('inbox.modal.na')}</p>
                </div>
              </div>
              <div>
                <label className="admin-form-label text-tertiary block mb-2">{t('inbox.modal.body_label')}</label>
                <div className="bg-surface-container-low p-6 border border-surface-variant admin-body-text text-secondary italic">"{selectedMsg.message}"</div>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row">
                <a href={`mailto:${selectedMsg.email}`} className="flex-1 bg-primary text-white py-3 text-center admin-card-label uppercase hover:bg-tertiary transition-colors">{t('inbox.modal.reply_email')}</a>
                {selectedMsg.whatsapp_number && (
                  <a href={`https://wa.me/${selectedMsg.whatsapp_number.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className="flex-1 border border-green-600 text-green-600 py-3 text-center admin-card-label uppercase hover:bg-green-50 transition-colors">{t('inbox.modal.reply_whatsapp')}</a>
                )}
              </div>
            </div>
            <div className="bg-surface-container-low px-4 py-4 text-right sm:px-6 lg:px-8">
              <Button variant="secondary" onClick={() => setSelectedMsg(null)} className="w-full sm:w-auto">{t('inbox.modal.close')}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
