import { getCurrentUser } from '../../utils/auth'
import { useTranslation } from 'react-i18next'

export const TopAppBar = ({ onMenuClick }) => {
  const user = getCurrentUser()
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  
  // Translated role label (e.g. "catalog_manager" -> "Product Manager" / "مسؤول المنتجات")
  const formatRole = (role) => {
    if (!role) return t('common.user')
    const key = `users.role_${role}`
    if (i18n.exists(key)) return t(key)
    return role
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ')
  }

  return (
    <header className={`fixed top-0 z-30 flex h-16 items-center justify-between border-b border-outline-variant/20 px-4 glass-header sm:px-6 lg:px-8 ${
      isAr ? 'left-0 right-0 lg:right-64' : 'left-0 right-0 lg:left-64'
    }`}>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="Open sidebar"
          onClick={onMenuClick}
          className="flex h-10 w-10 items-center justify-center border border-outline-variant/30 text-primary transition-colors hover:bg-surface-container-low lg:hidden"
        >
          <span className="material-symbols-outlined">menu</span>
        </button>
      </div>

      {/* Right Section - Actions & Profile */}
      <div className="flex items-center gap-3 sm:gap-4 lg:gap-6">

        {/* Divider */}
        <div className="hidden h-8 w-px bg-outline-variant opacity-20 sm:block"></div>

        {/* User Profile */}
        <div className="flex items-center gap-3">
          <div className={`${isAr ? 'text-left' : 'text-right'} hidden sm:block`}>
            <p className="admin-meta-text uppercase text-primary">
              {formatRole(user?.role)}
            </p>
            <p className="admin-meta-sub text-secondary">{user?.name || t('common.administrator')}</p>
          </div>
          <div aria-hidden="true" className="flex h-10 w-10 items-center justify-center border border-primary bg-surface-container-low text-primary">
            <span className="material-symbols-outlined">person</span>
          </div>
        </div>
      </div>
    </header>
  )
}
