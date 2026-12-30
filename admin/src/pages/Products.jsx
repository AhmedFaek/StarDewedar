import { useState, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Badge, ImageUploadPreview } from '../components'
import { Pagination } from '../components/ui/Pagination'
import * as productService from '../services/productService'
import { formatCurrency } from '../utils/helpers'
import * as categoryService from '../services/categoryService'

export default function ProductsPage() {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [currentPage, setCurrentPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [selectedProduct, setSelectedProduct] = useState(null)
  const [isSaving, setIsSaving] = useState(false)
  const [formData, setFormData] = useState({ name_en: '', name_ar: '', description_en: '', description_ar: '', price: '', category_id: '' })
  const [catalogs, setCatalogs] = useState([])
  const [images, setImages] = useState([])
  const catalogInputRef = useRef(null)

  const handleCatalogChange = (e) => {
    const files = Array.from(e.target.files || [])
    if (files.length > 0) {
      setCatalogs(files)
    }
    if (catalogInputRef.current) {
      catalogInputRef.current.value = ''
    }
  }

  const handleRemoveCatalog = () => {
    setCatalogs([])
    if (catalogInputRef.current) {
      catalogInputRef.current.value = ''
    }
  }

  const formatPriceInput = (raw) => {
    const digits = String(raw ?? '').replace(/[^0-9]/g, '')
    return digits ? Number(digits).toLocaleString('en-US') : ''
  }

  const priceRaw = formData.price.replace(/,/g, '')

  useEffect(() => { fetchProducts(); fetchCategories() }, [])

  const fetchProducts = async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await productService.getAllProducts()
      setProducts(data || [])
    } catch (err) {
      setError(err.message || t('common.error'))
    } finally {
      setLoading(false)
    }
  }

  const fetchCategories = async () => {
    try {
      const data = await categoryService.getAllCategories()
      setCategories(data || [])
    } catch (err) {
      console.error('Failed to load categories:', err)
    }
  }

  const itemsPerPage = 4
  const totalPages = Math.ceil(products.length / itemsPerPage)
  const startIdx = (currentPage - 1) * itemsPerPage
  const displayedData = products.slice(startIdx, startIdx + itemsPerPage)

  const openAddModal = () => {
    setSelectedProduct(null)
    setFormData({ name_en: '', name_ar: '', description_en: '', description_ar: '', price: '', category_id: '' })
    setCatalogs([])
    setImages([])
    setIsModalOpen(true)
  }

  const openEditModal = (product) => {
    setSelectedProduct(product)
    setFormData({ name_en: product.name_en || '', name_ar: product.name_ar || '', description_en: product.description_en || '', description_ar: product.description_ar || '', price: formatPriceInput(product.price), category_id: product.category_id || '' })
    setCatalogs([])
    setImages([])
    setIsModalOpen(true)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setError(null)
    setIsSaving(true)
    try {
      if (selectedProduct?.id) {
        await productService.updateProduct(selectedProduct.id, { ...formData, price: priceRaw })
        setSuccess(t('products.save_success'))
      } else {
        const formDataObj = new FormData()
        formDataObj.append('name_en', formData.name_en)
        formDataObj.append('name_ar', formData.name_ar)
        formDataObj.append('description_en', formData.description_en)
        formDataObj.append('description_ar', formData.description_ar)
        formDataObj.append('price', priceRaw)
        formDataObj.append('category_id', formData.category_id)
        images.forEach(img => formDataObj.append('images', img))
        if (catalogs.length > 0) formDataObj.append('catalog', catalogs[0])
        await productService.createProduct(formDataObj)
        setSuccess(t('products.save_success'))
      }
      await fetchProducts()
      setImages([])
      setCatalogs([])
      setIsModalOpen(false)
      setTimeout(() => setSuccess(null), 3000)
    } catch (err) {
      setError(err.code === 'UPLOAD_TOO_LARGE'
        ? t('products.upload_too_large')
        : err.code === 'IMAGE_DIMENSIONS_TOO_LARGE'
          ? t('products.upload_dimensions_too_large')
        : ['INVALID_UPLOAD', 'INVALID_MULTIPART', 'INVALID_UPLOAD_REQUEST'].includes(err.code)
          ? t('products.upload_invalid')
          : err.message || t('products.save_error'))
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async (id) => {
    if (!window.confirm(t('products.delete_confirm'))) return
    setError(null)
    try {
      await productService.deleteProduct(id)
      setSuccess(t('products.delete_success'))
      await fetchProducts()
      if (currentPage > totalPages - 1) setCurrentPage(Math.max(1, currentPage - 1))
      setTimeout(() => setSuccess(null), 3000)
    } catch (err) {
      setError(err.message || t('common.error'))
    }
  }

  return (
    <div className="max-w-full relative">
      {error && <div className="mb-6 p-4 bg-error-container border border-error text-on-error-container rounded"><p className="admin-body-text font-medium">{error}</p></div>}
      {success && <div className="mb-6 p-4 bg-tertiary-fixed border border-tertiary text-on-tertiary-fixed rounded"><p className="admin-body-text font-medium">{success}</p></div>}

      <div className="mb-8 flex flex-col gap-4 sm:mb-10 sm:flex-row sm:items-end sm:justify-between lg:mb-12">
        <div>
          <span className="text-tertiary admin-meta-text uppercase mb-2 block">{t('products.subtitle')}</span>
          <h2 className="admin-page-title text-on-surface">{t('products.title')}<span className="text-on-surface">.</span></h2>
        </div>
        <Button variant="tertiary" size="lg" icon="add_box" onClick={openAddModal} disabled={loading} className="w-full sm:w-auto">{t('products.add_button')}</Button>
      </div>

      {loading && !products.length ? (
        <div className="flex items-center justify-center py-20"><p className="text-secondary admin-body-text">{t('products.loading')}</p></div>
      ) : (
        <div className="bg-surface-container-lowest border border-surface-variant overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-surface-variant">
                  <th className="px-8 py-5 admin-table-th text-secondary">{t('products.table.id')}</th>
                  <th className="px-8 py-5 admin-table-th text-secondary">Name</th>
                  <th className="px-8 py-5 admin-table-th text-secondary text-right">{t('products.table.price')}</th>
                  <th className="px-8 py-5 admin-table-th text-secondary text-right">{t('products.table.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-variant">
                {displayedData.length > 0 ? displayedData.map((item) => (
                  <tr key={item.id} className="hover:bg-surface-container-low transition-colors group">
                    <td className="px-8 py-6 admin-card-desc font-mono text-slate-400">#{String(item.id).slice(0, 5)}</td>
                    <td className="px-8 py-6"><span className="block font-semibold text-on-surface font-headline uppercase admin-body-text">{item.name_en}</span><span className="block admin-card-desc text-secondary">{item.name_ar}</span></td>
                    <td className="px-8 py-6 text-right font-mono font-semibold text-on-surface admin-body-text">{formatCurrency(item.price)}</td>
                    <td className="px-8 py-6 text-right">
                      <div className="row-actions flex justify-end gap-4">
                        <button onClick={() => openEditModal(item)} className="text-primary hover:text-tertiary transition-colors flex items-center gap-1 admin-card-label uppercase">
                          <span className="material-symbols-outlined text-sm">edit</span>{t('common.edit')}
                        </button>
                        <button onClick={() => handleDelete(item.id)} className="text-error hover:opacity-70 transition-opacity flex items-center gap-1 admin-card-label uppercase">
                          <span className="material-symbols-outlined text-sm">delete</span>{t('common.delete')}
                        </button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan="4" className="px-8 py-12 text-center text-secondary admin-body-text">{t('products.no_products')}</td></tr>
                )}
              </tbody>
            </table>
          </div>
          {products.length > 0 && <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={setCurrentPage} totalDisplayed={displayedData.length} totalItems={products.length} variant="table" />}
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
          <div className="bg-surface-container-lowest border border-surface-variant w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <form onSubmit={handleSave}>
              <div className="sticky top-0 z-10 flex items-center justify-between border-b border-surface-variant bg-surface-container-low px-4 py-4 sm:px-6 sm:py-5 lg:px-8 lg:py-6">
                <h3 className="admin-modal-title text-on-surface uppercase">
                  {selectedProduct?.id ? t('products.modal.edit_title') : t('products.modal.add_title')}<span className="text-on-surface">.</span>
                </h3>
                <button type="button" onClick={() => setIsModalOpen(false)} className="text-secondary hover:text-primary transition-colors" disabled={isSaving}><span className="material-symbols-outlined">close</span></button>
              </div>
              <div className="space-y-6 p-4 sm:p-6 lg:space-y-8 lg:p-8">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-6">
                  <div>
                    <label className="admin-form-label text-tertiary block mb-2">Name (EN)</label>
                    <input className="w-full bg-surface-container-low border border-surface-variant px-4 py-3 admin-input-text text-on-surface font-medium placeholder:text-secondary focus:outline-none focus:border-tertiary uppercase" value={formData.name_en} onChange={(e) => setFormData({ ...formData, name_en: e.target.value })} placeholder="e.g. Low-voltage distribution panel" required disabled={isSaving} />
                  </div>
                  <div>
                    <label className="admin-form-label text-tertiary block mb-2">الاسم (AR)</label>
                    <input className="w-full bg-surface-container-low border border-surface-variant px-4 py-3 admin-input-text text-on-surface font-medium placeholder:text-secondary focus:outline-none focus:border-tertiary" value={formData.name_ar} onChange={(e) => setFormData({ ...formData, name_ar: e.target.value })} placeholder="مثال: لوحة توزيع جهد منخفض" required disabled={isSaving} />
                  </div>
                  <div>
                    <label className="admin-form-label text-tertiary block mb-2">{t('products.modal.price_label')}</label>
                    <input type="text" inputMode="numeric" className="w-full bg-surface-container-low border border-surface-variant px-4 py-3 admin-input-text text-on-surface font-mono focus:outline-none focus:border-tertiary" value={formData.price} onChange={(e) => setFormData({ ...formData, price: formatPriceInput(e.target.value) })} placeholder="0" disabled={isSaving} />
                  </div>
                  <div>
                    <label className="admin-form-label text-tertiary block mb-2">{t('products.modal.category_label')}</label>
                    <select className="w-full bg-surface-container-low border border-surface-variant px-4 py-3 admin-input-text text-on-surface font-medium focus:outline-none focus:border-tertiary uppercase" value={formData.category_id} onChange={(e) => setFormData({ ...formData, category_id: e.target.value })} required disabled={isSaving}>
                      <option value="" disabled>{t('products.modal.category_placeholder')}</option>
                      <optgroup label={t('categories.modal.type_product')}>
                        {categories.filter(c => c.type === 'product').map(cat => <option key={cat.id} value={cat.id}>{isAr ? cat.name_ar || cat.name_en : cat.name_en || cat.name_ar}</option>)}
                      </optgroup>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-6">
                  <div>
                    <label className="admin-form-label text-tertiary block mb-2">Description (EN)</label>
                    <textarea className="w-full bg-surface-container-low border border-surface-variant px-4 py-3 admin-input-text text-on-surface placeholder:text-secondary focus:outline-none focus:border-tertiary resize-none" value={formData.description_en} onChange={(e) => setFormData({ ...formData, description_en: e.target.value })} placeholder="Describe the product's function, specifications, and typical application." rows="3" disabled={isSaving} />
                  </div>
                  <div>
                    <label className="admin-form-label text-tertiary block mb-2">الوصف (AR)</label>
                    <textarea className="w-full bg-surface-container-low border border-surface-variant px-4 py-3 admin-input-text text-on-surface placeholder:text-secondary focus:outline-none focus:border-tertiary resize-none" value={formData.description_ar} onChange={(e) => setFormData({ ...formData, description_ar: e.target.value })} placeholder="اشرح وظيفة المنتج ومواصفاته الفنية واستخداماته." rows="3" disabled={isSaving} />
                  </div>
                </div>
                {selectedProduct?.id ? (
                  <div className="pt-6 border-t border-surface-variant">
                    <ImageUploadPreview
                      mode="edit"
                      existingImages={selectedProduct.images || []}
                      savedTitle={t('products.modal.saved_images_title')}
                      emptySavedText={t('products.modal.no_saved_images')}
                    />
                  </div>
                ) : (
                  <div className="pt-6 border-t border-surface-variant space-y-5">
                    <label className="admin-form-label text-tertiary block">{t('products.modal.assets_label')}</label>
                    <div className="relative">
                      <label className={`block cursor-pointer bg-surface-container-low border-2 border-dashed border-surface-variant p-5 text-center hover:border-tertiary transition-all ${isSaving ? 'opacity-50 pointer-events-none' : ''}`}>
                        <span className="material-symbols-outlined text-tertiary block mb-2">picture_as_pdf</span>
                        <span className="admin-badge-text uppercase text-secondary block">{catalogs.length > 0 ? catalogs[0]?.name : t('products.modal.catalog_label')}</span>
                        <input
                          ref={catalogInputRef}
                          type="file"
                          className="hidden"
                          accept=".pdf,application/pdf"
                          onChange={handleCatalogChange}
                          disabled={isSaving}
                        />
                        <span className="mt-2 block admin-card-desc text-secondary">{t('products.modal.catalog_limits')}</span>
                      </label>
                      {catalogs.length > 0 && (
                        <button
                          type="button"
                          onClick={handleRemoveCatalog}
                          disabled={isSaving}
                          aria-label={t('products.modal.remove_catalog')}
                          title={t('products.modal.remove_catalog')}
                          className="absolute end-2.5 top-2.5 inline-flex items-center gap-1 rounded border border-error/30 bg-white px-2 py-1 admin-badge-text uppercase text-error transition-colors hover:bg-error hover:text-white disabled:opacity-50"
                        >
                          <span className="material-symbols-outlined text-sm leading-none" aria-hidden="true">close</span>
                          <span>{t('products.modal.remove_catalog')}</span>
                        </button>
                      )}
                    </div>
                    <ImageUploadPreview
                      mode="create"
                      selectedFiles={images}
                      onFilesChange={setImages}
                      maxFiles={5}
                      disabled={isSaving}
                      uploadLabel={t('products.modal.images_label')}
                      selectedCountText={t('products.modal.images_selected', { count: images.length })}
                      limitsText={t('products.modal.images_limits')}
                    />
                  </div>
                )}
              </div>
              <div className="sticky bottom-0 flex flex-col-reverse gap-3 border-t border-surface-variant bg-surface-container-low px-4 py-4 sm:flex-row sm:items-center sm:justify-end sm:gap-4 sm:px-6 lg:gap-6 lg:px-8 lg:py-6">
                <button type="button" onClick={() => setIsModalOpen(false)} className="admin-card-label uppercase text-secondary hover:text-error transition-colors disabled:opacity-50" disabled={isSaving}>{t('common.discard')}</button>
                <Button type="submit" variant="tertiary" disabled={isSaving} className="w-full sm:min-w-[180px] sm:w-auto">
                  {isSaving ? t('common.processing') : t('products.modal.submit')}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
