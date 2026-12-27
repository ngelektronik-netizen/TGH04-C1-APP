import React, { useState, useRef } from 'react';
import { GalleryCategory, GalleryImage, UserRole } from '../types/football';
import { readAndCompressGalleryImageFile } from '../utils/photoStorage';
import {
  Camera,
  Upload,
  Edit2,
  Trash2,
  Search,
  X,
  Check,
  Save,
  ChevronLeft,
  ChevronRight,
  Download,
  Image as ImageIcon,
  Plus,
  Loader2,
  Calendar,
  ZoomIn,
} from 'lucide-react';
import { SectionBannerContainer, SectionBannerEditButton } from './SectionBannerCustomizer';

interface BilderGalerieViewProps {
  images: GalleryImage[];
  userRole: UserRole;
  currentUsername: string;
  onUploadImages: (
    items: Array<{
      title: string;
      category: GalleryCategory;
      date: string;
      description?: string;
      imageUrl: string;
    }>
  ) => void;
  onReplaceImageFile: (id: string, newImageUrl: string) => void;
  onUpdateImage: (
    id: string,
    updates: {
      title: string;
      category: GalleryCategory;
      date: string;
      description?: string;
      imageUrl?: string;
    }
  ) => void;
  onDeleteImage: (id: string) => void;
  onManualSave?: () => void;
  isManualSavedSuccess?: boolean;
}

const CATEGORIES: Array<'Alle' | GalleryCategory> = [
  'Alle',
  'Spieltag',
  'Training',
  'Turnier',
  'Team & Kabine',
];

const GALLERY_CATEGORIES: GalleryCategory[] = [
  'Spieltag',
  'Training',
  'Turnier',
  'Team & Kabine',
];

export const BilderGalerieView: React.FC<BilderGalerieViewProps> = ({
  images,
  userRole,
  onUploadImages,
  onReplaceImageFile,
  onUpdateImage,
  onDeleteImage,
  onManualSave,
  isManualSavedSuccess,
}) => {
  const canManage = userRole === 'admin' || userRole === 'admin2' || userRole === 'trainer';

  const [selectedCategory, setSelectedCategory] = useState<'Alle' | GalleryCategory>('Alle');
  const [searchQuery, setSearchQuery] = useState('');
  const [isProcessingUpload, setIsProcessingUpload] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Add / Upload Modal State (single image with custom metadata)
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addTitle, setAddTitle] = useState('');
  const [addCategory, setAddCategory] = useState<GalleryCategory>('Spieltag');
  const [addDate, setAddDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [addDescription, setAddDescription] = useState('');
  const [addPreviewUrl, setAddPreviewUrl] = useState('');
  const [isAddProcessing, setIsAddProcessing] = useState(false);

  // Edit / Ändern Modal State
  const [editingItem, setEditingItem] = useState<GalleryImage | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<GalleryCategory>('Spieltag');
  const [editDate, setEditDate] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editPreviewUrl, setEditPreviewUrl] = useState('');
  const [isEditProcessing, setIsEditProcessing] = useState(false);

  const batchFileInputRef = useRef<HTMLInputElement | null>(null);
  const perCardFileInputsRef = useRef<Record<string, HTMLInputElement | null>>({});

  const filteredImages = images.filter((img) => {
    if (selectedCategory !== 'Alle' && img.category !== selectedCategory) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const haystack = `${img.title} ${img.category} ${img.description || ''} ${img.date} ${img.uploadedBy}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const formatDateDe = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleDateString('de-DE', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  const getCategoryBadgeStyle = (category: GalleryCategory) => {
    switch (category) {
      case 'Spieltag':
        return 'bg-red-50 text-red-700 border-red-200';
      case 'Training':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'Turnier':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'Team & Kabine':
        return 'bg-sky-50 text-sky-700 border-sky-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  // Instant multi-file upload from top bar
  const handleBatchFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setUploadError(null);
    setIsProcessingUpload(true);
    try {
      const todayIso = new Date().toLocaleDateString('en-CA');
      const fallbackCat: GalleryCategory =
        selectedCategory === 'Alle' ? 'Spieltag' : selectedCategory;

      const prepared: Array<{
        title: string;
        category: GalleryCategory;
        date: string;
        description?: string;
        imageUrl: string;
      }> = [];

      for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        const compressed = await readAndCompressGalleryImageFile(file);
        if (compressed) {
          const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
          prepared.push({
            title: cleanName || 'Team-Foto',
            category: fallbackCat,
            date: todayIso,
            imageUrl: compressed,
          });
        }
      }

      if (prepared.length === 0) {
        setUploadError('Bitte nur gültige Bilddateien (JPG, PNG, WebP) auswählen.');
      } else {
        onUploadImages(prepared);
      }
    } catch {
      setUploadError('Fehler beim Verarbeiten der ausgewählten Bilder.');
    } finally {
      setIsProcessingUpload(false);
    }
  };

  // Per-card quick replace ("Hochladen" button directly on each image card)
  const handlePerCardFileChange = async (
    imageId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    setUploadError(null);
    try {
      const compressed = await readAndCompressGalleryImageFile(file);
      if (compressed) {
        onReplaceImageFile(imageId, compressed);
      }
    } catch {
      setUploadError('Das Bild konnte nicht ersetzt werden.');
    }
  };

  // Modal upload handler
  const handleAddModalFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    setIsAddProcessing(true);
    try {
      const compressed = await readAndCompressGalleryImageFile(file);
      if (compressed) {
        setAddPreviewUrl(compressed);
        if (!addTitle.trim()) {
          setAddTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim());
        }
      }
    } finally {
      setIsAddProcessing(false);
    }
  };

  const handleSubmitAddModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addPreviewUrl) {
      setUploadError('Bitte zuerst ein Bild auswählen.');
      return;
    }
    onUploadImages([
      {
        title: addTitle.trim() || 'Team-Foto',
        category: addCategory,
        date: addDate || new Date().toLocaleDateString('en-CA'),
        description: addDescription.trim() || undefined,
        imageUrl: addPreviewUrl,
      },
    ]);
    setIsAddModalOpen(false);
    setAddTitle('');
    setAddDescription('');
    setAddPreviewUrl('');
    setUploadError(null);
  };

  const openEditModal = (item: GalleryImage) => {
    setEditingItem(item);
    setEditTitle(item.title);
    setEditCategory(item.category);
    setEditDate(item.date);
    setEditDescription(item.description || '');
    setEditPreviewUrl(item.imageUrl);
    setUploadError(null);
  };

  const handleEditModalFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    setIsEditProcessing(true);
    try {
      const compressed = await readAndCompressGalleryImageFile(file);
      if (compressed) {
        setEditPreviewUrl(compressed);
      }
    } finally {
      setIsEditProcessing(false);
    }
  };

  const handleSubmitEditModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    onUpdateImage(editingItem.id, {
      title: editTitle.trim() || editingItem.title,
      category: editCategory,
      date: editDate || editingItem.date,
      description: editDescription.trim() || undefined,
      imageUrl: editPreviewUrl || editingItem.imageUrl,
    });
    setEditingItem(null);
  };

  const activeLightboxItem =
    lightboxIndex !== null && filteredImages[lightboxIndex]
      ? filteredImages[lightboxIndex]
      : null;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <SectionBannerContainer
        sectionId="galerie"
        defaultBorderClass="border border-slate-300"
        className="bg-white rounded-3xl p-5 sm:p-7 shadow-sm"
      >
        <div className="relative z-10 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-violet-50 border border-violet-200 flex items-center justify-center text-violet-700 shrink-0 shadow-xs">
              <Camera className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                  Bilder-Galerie · TG Hilgen 04 C1
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-violet-100 text-violet-800 border border-violet-200 tabular-nums">
                  {images.length} / 60 Fotos
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Mannschaftsfotos, Spieltagseindrücke, Turniere und Trainingsmomente – direkt hochladen, ändern und verwalten.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManage && (
              <>
                <input
                  ref={batchFileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleBatchFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => batchFileInputRef.current?.click()}
                  disabled={isProcessingUpload || images.length >= 60}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-black shadow-xs transition-all active:scale-95 disabled:opacity-60"
                >
                  {isProcessingUpload ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Wird geladen...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      <span>Bilder hochladen</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAddTitle('');
                    setAddCategory(selectedCategory === 'Alle' ? 'Spieltag' : selectedCategory);
                    setAddDate(new Date().toLocaleDateString('en-CA'));
                    setAddDescription('');
                    setAddPreviewUrl('');
                    setUploadError(null);
                    setIsAddModalOpen(true);
                  }}
                  disabled={images.length >= 60}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold transition-colors disabled:opacity-60"
                >
                  <Plus className="w-4 h-4 text-violet-700" />
                  <span>Mit Beschreibung</span>
                </button>
              </>
            )}

            {onManualSave && (
              <button
                type="button"
                onClick={onManualSave}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black shadow-xs transition-all active:scale-95 whitespace-nowrap shrink-0 ${
                  isManualSavedSuccess
                    ? 'bg-red-700 text-white ring-2 ring-red-300'
                    : 'bg-red-600 hover:bg-red-700 text-white'
                }`}
              >
                {isManualSavedSuccess ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Gespeichert! ✓</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    <span>Speichern</span>
                  </>
                )}
              </button>
            )}

            <SectionBannerEditButton sectionId="galerie" label="Bilder-Galerie · TG Hilgen 04 C1" />
          </div>
        </div>

        {uploadError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between gap-2">
            <span>⚠️ {uploadError}</span>
            <button
              type="button"
              onClick={() => setUploadError(null)}
              className="p-0.5 rounded hover:bg-rose-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Filter & Search Toolbar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-slate-200">
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => {
              const count =
                cat === 'Alle'
                  ? images.length
                  : images.filter((i) => i.category === cat).length;
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {cat} ({count})
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Bild suchen (Titel, Kategorie, Datum)..."
              className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/25 focus:bg-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
        </div>
      </SectionBannerContainer>

      {/* Gallery Grid */}
      {filteredImages.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-3xl p-10 text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-violet-50 border border-violet-200 flex items-center justify-center mx-auto text-violet-600">
            <ImageIcon className="w-8 h-8" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-base font-black text-slate-900">
              {images.length === 0
                ? 'Noch keine Bilder in der Galerie'
                : 'Keine passenden Bilder gefunden'}
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              {images.length === 0
                ? 'Laden Sie hier die ersten Mannschaftsfotos, Spieltagsmomente oder Turnierbilder für das gesamte Team hoch.'
                : 'Passen Sie die Kategorie oder den Suchbegriff an, um alle gespeicherten Bilder zu sehen.'}
            </p>
          </div>
          {canManage && images.length === 0 && (
            <button
              type="button"
              onClick={() => batchFileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-black shadow-xs transition-all active:scale-95"
            >
              <Upload className="w-4 h-4" />
              <span>Erstes Bild hochladen</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredImages.map((item, idx) => {
            const hasImage = Boolean(item.imageUrl && !item.imageUrl.startsWith('data:image/svg+xml'));
            return (
              <div
                key={item.id}
                className="bg-white border border-slate-300 rounded-3xl overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col justify-between group"
              >
                {/* Image Preview */}
                <div>
                  <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                    {hasImage ? (
                      <button
                        type="button"
                        onClick={() => setLightboxIndex(idx)}
                        className="w-full h-full block focus:outline-none"
                        title="Bild vergrößern"
                      >
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/20 transition-colors flex items-center justify-center">
                          <span className="opacity-0 group-hover:opacity-100 transition-opacity px-3 py-1.5 rounded-xl bg-white/95 text-slate-900 text-xs font-bold shadow-md flex items-center gap-1.5">
                            <ZoomIn className="w-3.5 h-3.5 text-violet-700" />
                            <span>Vergrößern</span>
                          </span>
                        </div>
                      </button>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-1.5 p-4 text-center">
                        <ImageIcon className="w-8 h-8" />
                        <span className="text-[11px] font-semibold">
                          Bild wird geladen oder neu hochladen
                        </span>
                      </div>
                    )}

                    <span
                      className={`absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-black border shadow-2xs ${getCategoryBadgeStyle(
                        item.category
                      )}`}
                    >
                      {item.category}
                    </span>
                  </div>

                  {/* Metadata */}
                  <div className="p-4 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-black text-slate-900 leading-snug line-clamp-2">
                        {item.title}
                      </h3>
                    </div>
                    {item.description && (
                      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                        {item.description}
                      </p>
                    )}
                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        {formatDateDe(item.date)}
                      </span>
                      <span className="truncate max-w-[130px] font-semibold text-slate-600">
                        von {item.uploadedBy}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Per-Image Controls: Hochladen · Ändern · Löschen */}
                <div className="px-4 pb-4 pt-2.5 border-t border-slate-100 space-y-2">
                  {canManage ? (
                    <>
                      <input
                        ref={(el) => {
                          perCardFileInputsRef.current[item.id] = el;
                        }}
                        type="file"
                        accept="image/*"
                        onChange={(e) => handlePerCardFileChange(item.id, e)}
                        className="hidden"
                      />

                      {confirmDeleteId === item.id ? (
                        <div className="flex items-center justify-between gap-2 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5 text-xs">
                          <span className="font-bold text-rose-800">Bild löschen?</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteImage(item.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black text-[11px]"
                            >
                              Ja
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold text-[11px] hover:bg-slate-100"
                            >
                              Nein
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 gap-1.5">
                          <button
                            type="button"
                            onClick={() => perCardFileInputsRef.current[item.id]?.click()}
                            className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl bg-violet-50 hover:bg-violet-100 border border-violet-200 text-violet-800 text-[11px] font-bold transition-colors"
                            title="Neues Bild für diesen Eintrag hochladen"
                          >
                            <Upload className="w-3 h-3 shrink-0" />
                            <span>Hochladen</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-bold transition-colors"
                            title="Titel, Kategorie, Datum oder Bild ändern"
                          >
                            <Edit2 className="w-3 h-3 shrink-0" />
                            <span>Ändern</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold transition-colors"
                            title="Dieses Bild löschen"
                          >
                            <Trash2 className="w-3 h-3 shrink-0" />
                            <span>Löschen</span>
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    hasImage && (
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setLightboxIndex(idx)}
                          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors"
                        >
                          <ZoomIn className="w-3.5 h-3.5 text-violet-700" />
                          <span>Ansehen</span>
                        </button>
                        <a
                          href={item.imageUrl}
                          download={`${item.title.replace(/[^a-z0-9äöüß_-]/gi, '_')}.jpg`}
                          className="px-3 py-1.5 rounded-xl bg-violet-50 hover:bg-violet-100 border border-violet-200 text-violet-800 text-xs font-bold flex items-center gap-1 transition-colors"
                          title="Bild herunterladen"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Bild mit Beschreibung hochladen */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Upload className="w-5 h-5 text-violet-600" />
                <h3 className="text-lg font-black text-slate-900">Neues Bild hochladen</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitAddModal} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">Bilddatei auswählen *</label>
                <label className="flex flex-col items-center justify-center border-2 border-dashed border-violet-300 rounded-2xl p-4 bg-violet-50/40 hover:bg-violet-50 cursor-pointer transition-colors">
                  {isAddProcessing ? (
                    <div className="flex items-center gap-2 py-4 text-violet-700 font-bold">
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Bild wird optimiert...</span>
                    </div>
                  ) : addPreviewUrl ? (
                    <div className="space-y-2 w-full text-center">
                      <img
                        src={addPreviewUrl}
                        alt="Vorschau"
                        className="max-h-44 mx-auto rounded-xl object-contain border border-slate-200"
                      />
                      <span className="text-[11px] font-bold text-violet-700 block">
                        Anderes Bild wählen
                      </span>
                    </div>
                  ) : (
                    <div className="py-4 text-center space-y-1 text-slate-600">
                      <Upload className="w-7 h-7 text-violet-600 mx-auto" />
                      <span className="font-bold block text-slate-800">
                        Hier klicken, um Foto auszuwählen
                      </span>
                      <span className="text-[11px] text-slate-500">JPG, PNG oder WebP</span>
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAddModalFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Titel *</label>
                <input
                  type="text"
                  required
                  value={addTitle}
                  onChange={(e) => setAddTitle(e.target.value)}
                  placeholder="z.B. Auswärtssieg in Solingen"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Kategorie</label>
                  <select
                    value={addCategory}
                    onChange={(e) => setAddCategory(e.target.value as GalleryCategory)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
                  >
                    {GALLERY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Datum</label>
                  <input
                    type="date"
                    value={addDate}
                    onChange={(e) => setAddDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Beschreibung (optional)</label>
                <textarea
                  rows={2}
                  value={addDescription}
                  onChange={(e) => setAddDescription(e.target.value)}
                  placeholder="Kurze Notiz zum Spiel, Turnier oder Training..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500/25"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-bold"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={!addPreviewUrl || isAddProcessing}
                  className="px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-black shadow-xs disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Bild hochladen</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Bild ändern / bearbeiten */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Edit2 className="w-5 h-5 text-amber-600" />
                <h3 className="text-lg font-black text-slate-900">Bild &amp; Daten ändern</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitEditModal} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">Bild ersetzen (optional)</label>
                <label className="flex flex-col items-center justify-center border-2 border-dashed border-amber-300 rounded-2xl p-3 bg-amber-50/30 hover:bg-amber-50/60 cursor-pointer transition-colors">
                  {isEditProcessing ? (
                    <div className="flex items-center gap-2 py-4 text-amber-700 font-bold">
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Neues Bild wird optimiert...</span>
                    </div>
                  ) : (
                    <div className="space-y-2 w-full text-center">
                      {editPreviewUrl && (
                        <img
                          src={editPreviewUrl}
                          alt={editTitle}
                          className="max-h-40 mx-auto rounded-xl object-contain border border-slate-200"
                        />
                      )}
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-amber-300 text-amber-800 font-bold text-[11px]">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Neues Foto hochladen / ersetzen</span>
                      </span>
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleEditModalFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Titel *</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/25"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Kategorie</label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as GalleryCategory)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/25"
                  >
                    {GALLERY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Datum</label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/25"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Beschreibung</label>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/25"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-bold"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={isEditProcessing}
                  className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black shadow-xs disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Änderungen speichern</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lightbox Modal */}
      {activeLightboxItem && lightboxIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxIndex(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-4xl w-full overflow-hidden shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border shrink-0 ${getCategoryBadgeStyle(
                    activeLightboxItem.category
                  )}`}
                >
                  {activeLightboxItem.category}
                </span>
                <h3 className="text-sm sm:text-base font-black text-slate-900 truncate">
                  {activeLightboxItem.title}
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={activeLightboxItem.imageUrl}
                  download={`${activeLightboxItem.title.replace(/[^a-z0-9äöüß_-]/gi, '_')}.jpg`}
                  className="p-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                  title="Herunterladen"
                >
                  <Download className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxIndex(null)}
                  className="p-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="relative bg-slate-950 flex items-center justify-center max-h-[70vh] min-h-[280px]">
              <img
                src={activeLightboxItem.imageUrl}
                alt={activeLightboxItem.title}
                className="max-h-[70vh] w-auto object-contain"
              />
              {filteredImages.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex(
                        (lightboxIndex - 1 + filteredImages.length) % filteredImages.length
                      )
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow-lg"
                    title="Vorheriges Bild"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightboxIndex((lightboxIndex + 1) % filteredImages.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow-lg"
                    title="Nächstes Bild"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-white border-t border-slate-200">
              <div>
                {activeLightboxItem.description && (
                  <p className="text-slate-800 font-medium mb-0.5">
                    {activeLightboxItem.description}
                  </p>
                )}
                <span>
                  {formatDateDe(activeLightboxItem.date)} · Hochgeladen von{' '}
                  <strong>{activeLightboxItem.uploadedBy}</strong>
                </span>
              </div>
              <span className="font-mono font-bold text-slate-500">
                {lightboxIndex + 1} / {filteredImages.length}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
