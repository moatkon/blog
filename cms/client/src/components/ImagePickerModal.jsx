import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Folder, FolderPlus, Image as ImageIcon, Loader2, Search, Upload, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { assetsAPI } from '../services/api'

const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.svg', '.webp', '.bmp', '.avif']

const isImage = (item) =>
  item.type === 'file' && IMAGE_EXTENSIONS.includes(String(item.ext || '').toLowerCase())

const clipboardImages = (data) => {
  const files = data?.files?.length
    ? Array.from(data.files)
    : Array.from(data?.items || [])
        .filter((item) => item.kind === 'file')
        .map((item) => item.getAsFile())
  return files.filter((file) => file?.type.startsWith('image/'))
}

const ImagePickerModal = ({ isOpen, onClose, onSelectImage }) => {
  const dialogRef = useRef(null)
  const listRef = useRef(null)
  const [items, setItems] = useState([])
  const [currentPath, setCurrentPath] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadedPaths, setUploadedPaths] = useState(null)
  const [folderName, setFolderName] = useState(null)
  const [creating, setCreating] = useState(false)
  const naming = folderName !== null
  const busy = uploading || creating

  useEffect(() => {
    if (!isOpen) return
    dialogRef.current?.focus()
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    let cancelled = false
    setSearch('')
    setFolderName(null)
    setLoading(true)
    listRef.current.scrollTop = 0

    const loadAssets = async () => {
      try {
        const { data } = currentPath ? await assetsAPI.getFolder(currentPath) : await assetsAPI.getAll()
        if (cancelled) return
        // 新上传的图片排在目录和原有图片之前，方便直接选用。
        if (uploadedPaths) {
          data.sort((a, b) => Number(uploadedPaths.has(b.path)) - Number(uploadedPaths.has(a.path)))
        }
        setItems(data)
      } catch (error) {
        if (cancelled) return
        setItems([])
        console.error('Error loading assets:', error)
        toast.error('加载图片资源失败')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    loadAssets()
    return () => {
      cancelled = true
    }
  }, [isOpen, currentPath, uploadedPaths])

  useEffect(() => {
    if (!isOpen) return undefined
    const onKeyDown = (event) => {
      if (event.key !== 'Escape' || event.isComposing) return
      if (naming) {
        if (!creating) setFolderName(null)
      } else {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, onClose, naming, creating])

  const createFolder = async (event) => {
    event.preventDefault()
    const name = folderName.trim()
    if (!name || busy) return
    if (name.startsWith('.') || name === 'node_modules') {
      toast.error('不能创建隐藏文件夹或 node_modules')
      return
    }
    if (items.some((item) => item.name === name)) {
      toast.error('同名文件或文件夹已存在')
      return
    }
    setCreating(true)
    try {
      const { data } = await assetsAPI.createFolder({ name, parent: currentPath })
      setCurrentPath(data.path)
      toast.success('文件夹已创建', { id: 'picker-folder' })
    } catch (error) {
      toast.error(error.response?.data?.error || '创建文件夹失败')
    } finally {
      setCreating(false)
    }
  }

  const breadcrumbs = useMemo(() => ['全部', ...currentPath.split('/').filter(Boolean)], [currentPath])

  const navigateToBreadcrumb = (index) => {
    if (index === 0) {
      setCurrentPath('')
      return
    }
    setCurrentPath(currentPath.split('/').filter(Boolean).slice(0, index).join('/'))
  }

  const visibleItems = items.filter((item) => {
    if (item.type === 'directory') return !search || item.name.toLowerCase().includes(search.toLowerCase())
    if (!isImage(item)) return false
    return !search || item.name.toLowerCase().includes(search.toLowerCase())
  })

  const uploadFiles = useCallback(
    async (files) => {
      if (!files.length) return
      if (busy || naming) {
        toast.error(naming ? '请先完成或取消新建文件夹' : '图片上传中，请稍后再粘贴')
        return
      }

      setUploading(true)
      const folder = currentPath || 'images'
      const paths = new Set()
      for (const file of files) {
        try {
          const formData = new FormData()
          formData.append('file', file)
          formData.append('folder', folder)
          const { data } = await assetsAPI.upload(formData)
          paths.add(data.file.path)
        } catch (error) {
          toast.error(error.response?.data?.error || `${file.name} 上传失败`)
        }
      }
      if (paths.size) {
        toast.success(`已上传 ${paths.size} 张图片`)
        setCurrentPath(folder)
        setUploadedPaths(paths)
      }
      setUploading(false)
    },
    [busy, naming, currentPath]
  )

  useEffect(() => {
    if (!isOpen) return
    const onPaste = (event) => {
      const images = clipboardImages(event.clipboardData)
      if (!images.length) return
      event.preventDefault()
      event.stopPropagation()
      uploadFiles(images)
    }
    // 编辑器可能仍有焦点，在它处理粘贴前接收图片。
    window.addEventListener('paste', onPaste, true)
    return () => window.removeEventListener('paste', onPaste, true)
  }, [isOpen, uploadFiles])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center p-3 sm:p-6">
      <div className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px]" onClick={onClose} />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="选择图片"
        tabIndex={-1}
        className="card relative flex h-[82vh] w-full max-w-5xl animate-fadeIn flex-col overflow-hidden outline-none"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">选择图片</h2>
            <p className="mt-0.5 text-xs text-slate-500">按 ⌘V 或 Ctrl+V 粘贴上传，点击图片即可选用</p>
          </div>
          <button type="button" className="btn-icon -mr-2" aria-label="关闭" onClick={onClose}>
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/60 px-4 py-3 sm:px-5 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-center gap-1 overflow-x-auto text-sm">
            {currentPath && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const parts = currentPath.split('/').filter(Boolean)
                  setCurrentPath(parts.slice(0, -1).join('/'))
                }}
                className="mr-1 rounded-md p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                title="返回上级"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            {breadcrumbs.map((part, index) => (
              <React.Fragment key={`${part}-${index}`}>
                {index > 0 && <span className="text-slate-300">/</span>}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => navigateToBreadcrumb(index)}
                  className={`max-w-[10rem] shrink-0 truncate rounded px-1.5 py-1 ${
                    index === breadcrumbs.length - 1
                      ? 'font-medium text-slate-900'
                      : 'text-slate-500 hover:bg-slate-200/70'
                  }`}
                >
                  {part}
                </button>
              </React.Fragment>
            ))}
          </div>

          {naming ? (
            <form className="flex shrink-0 items-center gap-2" onSubmit={createFolder}>
              <input
                autoFocus
                aria-label="文件夹名称"
                placeholder="文件夹名称"
                className="input h-9 min-w-0 flex-1 text-xs md:w-52 md:flex-none"
                value={folderName}
                disabled={creating}
                onChange={(event) => setFolderName(event.target.value)}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={creating}
                onClick={() => setFolderName(null)}
              >
                取消
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={!folderName.trim() || creating}
              >
                {creating ? '创建中' : '创建'}
              </button>
            </form>
          ) : (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
              <div className="relative min-w-0 flex-1 max-[399px]:flex-none max-[399px]:w-full md:w-52 md:flex-none">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="搜索当前目录"
                  className="input h-9 py-1.5 pl-8 text-xs"
                />
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={busy || loading}
                onClick={() => setFolderName('')}
              >
                <FolderPlus className="h-3.5 w-3.5" />
                新建文件夹
              </button>
              <label className="btn btn-primary btn-sm cursor-pointer focus-within:ring-4 focus-within:ring-brand-500/15">
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                {uploading ? '上传中' : '上传'}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  disabled={uploading}
                  onChange={(event) => {
                    uploadFiles(Array.from(event.target.files))
                    event.target.value = ''
                  }}
                />
              </label>
            </div>
          )}
        </div>

        <div ref={listRef} className="flex-1 overflow-y-auto p-4 sm:p-5">
          {loading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
              {Array.from({ length: 10 }).map((_, index) => (
                <div key={index} className="skeleton aspect-square rounded-xl" />
              ))}
            </div>
          ) : visibleItems.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
              {visibleItems.map((item) => (
                <div key={item.path || item.name}>
                  {item.type === 'directory' ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setCurrentPath(item.path || item.name)}
                      className="group flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-center transition-colors hover:border-brand-300 hover:bg-brand-50/60"
                    >
                      <Folder className="h-9 w-9 text-brand-500" />
                      <span className="clamp-2 text-xs font-medium text-slate-600">{item.name}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectImage(item.path || item.name)}
                      className="group relative block aspect-square w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 transition-all hover:border-brand-400 hover:ring-4 hover:ring-brand-500/10"
                    >
                      <img
                        src={assetsAPI.preview(item.path || item.name)}
                        alt={item.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                      />
                      <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-slate-900/70 to-transparent px-2 pb-1.5 pt-6 text-left text-[11px] text-white">
                        {item.name}
                      </span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="grid h-14 w-14 place-items-center rounded-full bg-slate-100">
                <ImageIcon className="h-7 w-7 text-slate-400" />
              </div>
              <p className="mt-3 text-sm font-medium text-slate-600">
                {search ? '没有匹配的图片' : '当前目录还没有图片'}
              </p>
              <p className="mt-1 text-xs text-slate-400">可以直接上传图片，或返回上级文件夹</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default ImagePickerModal
