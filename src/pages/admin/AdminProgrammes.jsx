import { useState, useMemo, useEffect } from 'react';
import { useSite, useSiteDispatch } from '../../context/SiteContext';
import { useToast } from '../../context/ToastContext';
import {
  createProgramme,
  updateProgramme,
  deleteProgramme,
  deleteCloudinaryMedia,
  uploadGalleryMedia,
} from '../../services/supabaseService';
import {
  getGalleryMediaType,
  getMediaTypeFromUrl,
  getProgrammeMediaItems,
} from '../../services/mediaProcessing';
import MediaPreview from '../../components/common/MediaPreview';
import {
  FolderKanban,
  Plus,
  Search,
  Edit,
  Eye,
  Trash2,
  Archive,
  CheckCircle,
  Upload,
  X,
  ExternalLink,
  GraduationCap,
  Briefcase,
  ShieldCheck,
  Trees,
  SunMedium,
  Sparkles,
  HeartPulse,
  Droplet,
  Waves,
  Loader2,
  ArrowUp,
  ArrowDown,
  CornerDownRight,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import ConfirmModal from '../../components/common/ConfirmModal';

const programmeFormSchema = z.object({
  title: z.string().min(2, 'Title is required'),
  titleTamil: z.string().optional(),
  category: z.string().min(2, 'Category is required'),
  icon: z.string().default('GraduationCap'),
  imageUrl: z.string().min(1, 'Image URL is required'),
  description: z.string().min(10, 'Description must be at least 10 characters'),
  details: z.string().optional().default(''),
  parentId: z.string().optional().nullable().default(''),
  displayOrder: z.coerce.number().int().min(0).default(0),
  status: z.enum(['active', 'draft', 'archived']).default('active'),
});

const PRESET_ICONS = [
  { id: 'GraduationCap', label: 'Education', icon: GraduationCap },
  { id: 'Briefcase', label: 'Livelihood & Women', icon: Briefcase },
  { id: 'ShieldCheck', label: 'Drug-Free & Sports', icon: ShieldCheck },
  { id: 'Trees', label: 'Environment & Energy', icon: Trees },
  { id: 'HeartPulse', label: 'Sanitation & Healthcare', icon: HeartPulse },
  { id: 'Waves', label: 'Water Management', icon: Waves },
];

const PRESET_IMAGES = [
  {
    name: 'Rural Classroom',
    url: 'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=800&auto=format&fit=crop&q=80',
  },
  {
    name: 'Vocational Training',
    url: 'https://images.unsplash.com/photo-1544717305-2782549b5136?w=800&auto=format&fit=crop&q=80',
  },
  {
    name: 'Clean Water Project',
    url: 'https://images.unsplash.com/photo-1559827291-72ee739d0d9a?w=800&auto=format&fit=crop&q=80',
  },
  {
    name: 'Afforestation & Farm',
    url: 'https://images.unsplash.com/photo-1466692476868-aef1dfb1e735?w=800&auto=format&fit=crop&q=80',
  },
  {
    name: 'Solar Panel Array',
    url: 'https://images.unsplash.com/photo-1508514177221-188b1cf16e9d?w=800&auto=format&fit=crop&q=80',
  },
  {
    name: 'Health Camp',
    url: 'https://images.unsplash.com/photo-1576765608535-5f04d1e3f289?w=800&auto=format&fit=crop&q=80',
  },
];

export default function AdminProgrammes() {
  const { programmes, gallery, reloadSiteData } = useSite();
  const dispatch = useSiteDispatch();
  const { showSuccess, showError } = useToast();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');

  // Modals state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingProgramme, setEditingProgramme] = useState(null);
  const [viewingProgramme, setViewingProgramme] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [createMediaFiles, setCreateMediaFiles] = useState([]);
  const [createMediaPreviews, setCreateMediaPreviews] = useState([]);
  const [editMediaFiles, setEditMediaFiles] = useState([]);
  const [editMediaPreviews, setEditMediaPreviews] = useState([]);
  const [createGallerySelection, setCreateGallerySelection] = useState([]);
  const [editGallerySelection, setEditGallerySelection] = useState([]);
  const [editGallerySelectionChanged, setEditGallerySelectionChanged] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  const galleryImages = useMemo(() => {
    const seenUrls = new Set();
    return (gallery || []).filter((item) => {
      const url = item.imageUrl || item.image_url;
      if (
        item.status !== 'published' ||
        (item.mediaType || getMediaTypeFromUrl(url)) !== 'image' ||
        !url ||
        seenUrls.has(url)
      ) {
        return false;
      }
      seenUrls.add(url);
      return true;
    });
  }, [gallery]);

  useEffect(() => {
    const previews = createMediaFiles.map((file) => URL.createObjectURL(file));
    setCreateMediaPreviews(previews);
    return () => previews.forEach((url) => URL.revokeObjectURL(url));
  }, [createMediaFiles]);

  useEffect(() => {
    const previews = editMediaFiles.map((file) => URL.createObjectURL(file));
    setEditMediaPreviews(previews);
    return () => previews.forEach((url) => URL.revokeObjectURL(url));
  }, [editMediaFiles]);

  // Create form
  const createForm = useForm({
    resolver: zodResolver(programmeFormSchema),
    defaultValues: {
      title: '',
      titleTamil: '',
      category: 'Education',
      icon: 'GraduationCap',
      imageUrl: PRESET_IMAGES[0].url,
      description: '',
      details: '',
      parentId: '',
      displayOrder: 0,
      status: 'active',
    },
  });

  // Edit form
  const editForm = useForm({
    resolver: zodResolver(programmeFormSchema),
  });

  const programmeById = useMemo(() => {
    const map = new Map();
    (programmes || []).forEach((p) => map.set(p.id, p));
    return map;
  }, [programmes]);

  // Flatten programmes into hierarchical tree order (parent followed by its sorted children recursively)
  const hierarchicalProgrammes = useMemo(() => {
    const list = programmes || [];
    const childrenByParent = new Map();
    list.forEach((p) => {
      const pid = p.parentId && programmeById.has(p.parentId) ? p.parentId : null;
      if (!childrenByParent.has(pid)) childrenByParent.set(pid, []);
      childrenByParent.get(pid).push(p);
    });
    childrenByParent.forEach((group) =>
      group.sort((a, b) => (Number(a.displayOrder ?? 0) - Number(b.displayOrder ?? 0)))
    );

    const result = [];
    const visited = new Set();
    const walk = (parentId, depth) => {
      const nodes = childrenByParent.get(parentId) || [];
      nodes.forEach((node) => {
        if (visited.has(node.id)) return;
        visited.add(node.id);
        result.push({ ...node, _depth: depth });
        walk(node.id, depth + 1);
      });
    };
    walk(null, 0);
    return result;
  }, [programmes, programmeById]);

  const disallowedEditParentIds = useMemo(() => {
    if (!editingProgramme) return new Set();
    const blocked = new Set([editingProgramme.id]);
    let added = true;
    while (added) {
      added = false;
      (programmes || []).forEach((p) => {
        if (p.parentId && blocked.has(p.parentId) && !blocked.has(p.id)) {
          blocked.add(p.id);
          added = true;
        }
      });
    }
    return blocked;
  }, [editingProgramme, programmes]);

  // Filter programmes
  const filteredProgrammes = useMemo(() => {
    return hierarchicalProgrammes.filter((p) => {
      const matchesSearch =
        (p.title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.titleTamil || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.category || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.description || '').toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStatus = filterStatus === 'all' || p.status === filterStatus;
      return matchesSearch && matchesStatus;
    });
  }, [hierarchicalProgrammes, searchQuery, filterStatus]);

  // Counts
  const counts = useMemo(() => {
    const list = programmes || [];
    return {
      all: list.length,
      active: list.filter((p) => p.status === 'active').length,
      draft: list.filter((p) => p.status === 'draft').length,
      archived: list.filter((p) => p.status === 'archived').length,
    };
  }, [programmes]);

  // Handlers
  const handleOpenEdit = (prog) => {
    setEditingProgramme(prog);
    setEditMediaFiles([]);
    const galleryUrls = new Set(galleryImages.map((item) => item.imageUrl || item.image_url));
    setEditGallerySelection(
      getProgrammeMediaItems(prog)
        .filter((item) => item.mediaType === 'image' && galleryUrls.has(item.url))
        .map((item) => item.url)
        .slice(0, 4)
    );
    setEditGallerySelectionChanged(false);
    editForm.reset({
      title: prog.title || '',
      titleTamil: prog.titleTamil || '',
      category: prog.category || '',
      icon: prog.icon || 'GraduationCap',
      imageUrl: prog.imageUrl || PRESET_IMAGES[0].url,
      description: prog.description || '',
      details: prog.details || '',
      parentId: prog.parentId || '',
      displayOrder: Number(prog.displayOrder ?? 0),
      status: prog.status || 'active',
    });
  };

  const handleOpenCreateChild = (parentProg) => {
    const siblings = (programmes || []).filter((p) => p.parentId === parentProg.id);
    const nextOrder =
      siblings.length > 0
        ? Math.max(...siblings.map((s) => Number(s.displayOrder ?? 0))) + 1
        : 0;
    createForm.reset({
      title: '',
      titleTamil: '',
      category: parentProg.category || 'Education',
      icon: parentProg.icon || 'GraduationCap',
      imageUrl: parentProg.imageUrl || PRESET_IMAGES[0].url,
      description: '',
      details: '',
      parentId: parentProg.id,
      displayOrder: nextOrder,
      status: 'active',
    });
    setCreateMediaFiles([]);
    setCreateGallerySelection([]);
    setCreateModalOpen(true);
  };

  const handleMoveOrder = async (prog, direction) => {
    const parentKey = prog.parentId || null;
    const siblings = (programmes || [])
      .filter((p) => (p.parentId || null) === parentKey)
      .sort((a, b) => Number(a.displayOrder ?? 0) - Number(b.displayOrder ?? 0));

    const idx = siblings.findIndex((s) => s.id === prog.id);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return;

    const reordered = [...siblings];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, moved);

    try {
      await Promise.all(
        reordered.map(async (item, newOrder) => {
          if (Number(item.displayOrder ?? 0) === newOrder) return;
          const updated = await updateProgramme(item.id, { ...item, displayOrder: newOrder });
          dispatch({ type: 'UPDATE_PROGRAMME', payload: updated });
        })
      );
      if (typeof reloadSiteData === 'function') reloadSiteData();
      showSuccess(`Order updated for "${prog.title}".`, 'Reordered');
    } catch (err) {
      showError(err.message || 'Failed to reorder programme');
    }
  };

  const handleFormValidationError = (formErrors) => {
    const firstError = Object.values(formErrors || {}).find((err) => err?.message);
    showError(
      firstError?.message || 'Please check required programme fields before saving.',
      'Validation Error'
    );
  };

  const handleCreateMediaSelection = (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (files.length === 0) return;
    if (files.some((file) => !getGalleryMediaType(file))) {
      showError('Choose JPEG, PNG, WebP, MP4, or WebM files.');
      return;
    }
    if (files.filter((file) => getGalleryMediaType(file) === 'video').length > 1) {
      showError('Choose one video per programme. You can upload multiple images.');
      return;
    }
    setCreateGallerySelection([]);
    setCreateMediaFiles(files);
  };

  const handleEditMediaSelection = (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (files.length === 0) return;
    if (files.some((file) => !getGalleryMediaType(file))) {
      showError('Choose JPEG, PNG, WebP, MP4, or WebM files.');
      return;
    }
    if (files.filter((file) => getGalleryMediaType(file) === 'video').length > 1) {
      showError('Choose one video per programme. You can upload multiple images.');
      return;
    }
    setEditGallerySelection([]);
    setEditGallerySelectionChanged(true);
    setEditMediaFiles(files);
  };

  const toggleCreateGalleryImage = (url) => {
    const selected = createGallerySelection.includes(url);
    if (!selected && createGallerySelection.length >= 4) {
      showError('Select no more than four gallery images for the carousel.');
      return;
    }
    const nextSelection = selected
      ? createGallerySelection.filter((selectedUrl) => selectedUrl !== url)
      : [...createGallerySelection, url];
    setCreateGallerySelection(nextSelection);
    setCreateMediaFiles([]);
    createForm.setValue('imageUrl', nextSelection[0] || PRESET_IMAGES[0].url, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const toggleEditGalleryImage = (url) => {
    const selected = editGallerySelection.includes(url);
    if (!selected && editGallerySelection.length >= 4) {
      showError('Select no more than four gallery images for the carousel.');
      return;
    }
    const nextSelection = selected
      ? editGallerySelection.filter((selectedUrl) => selectedUrl !== url)
      : [...editGallerySelection, url];
    setEditGallerySelection(nextSelection);
    setEditGallerySelectionChanged(true);
    setEditMediaFiles([]);
    editForm.setValue('imageUrl', nextSelection[0] || editingProgramme.imageUrl, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const handleCreateSubmit = async (data) => {
    const uploadedMedia = [];
    try {
      setUploadingMedia(true);
      for (const file of createMediaFiles) {
        uploadedMedia.push(await uploadGalleryMedia(file));
      }
      const selectedGalleryMedia = createGallerySelection.map((url) => ({
        url,
        mediaType: 'image',
        publicId: null,
      }));
      const mediaGallery = uploadedMedia.length > 0
        ? uploadedMedia.map(({ publicUrl, publicId, mediaType }) => ({
            url: publicUrl,
            publicId,
            mediaType,
          }))
        : selectedGalleryMedia.length > 0
          ? selectedGalleryMedia
          : [{
            url: data.imageUrl,
            mediaType: getMediaTypeFromUrl(data.imageUrl),
            publicId: null,
          }];
      const primaryImage = mediaGallery.find((item) => item.mediaType === 'image');
      const payload = {
        ...data,
        parentId: data.parentId || null,
        displayOrder: Number(data.displayOrder || 0),
        details: (data.details || '').trim(),
        imageUrl: primaryImage?.url || data.imageUrl,
        mediaType: primaryImage?.mediaType || getMediaTypeFromUrl(data.imageUrl),
        cloudinaryPublicId: primaryImage?.publicId || null,
        mediaGallery,
        highlights: ['Community Engagement', 'Volunteer Participation', 'Sustainable Impact'],
      };
      const created = await createProgramme(payload);
      dispatch({
        type: 'ADD_PROGRAMME',
        payload: created,
      });
      if (typeof reloadSiteData === 'function') {
        reloadSiteData();
      }
      showSuccess(`New programme "${data.title}" saved to database successfully!`, 'Created');
      setCreateModalOpen(false);
      createForm.reset();
      setCreateMediaFiles([]);
      setCreateGallerySelection([]);
    } catch (err) {
      let message = err.message || 'Failed to create programme in database';
      for (const media of uploadedMedia) {
        if (media.publicId) {
          try {
            await deleteCloudinaryMedia(media.publicId, media.mediaType);
          } catch (cleanupError) {
            message += ` Cleanup also failed: ${cleanupError.message}`;
          }
        }
      }
      showError(message, 'Error');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleEditSubmit = async (data) => {
    const uploadedMedia = [];
    try {
      if (!editingProgramme) return;
      setUploadingMedia(true);
      for (const file of editMediaFiles) {
        uploadedMedia.push(await uploadGalleryMedia(file));
      }
      const previousImageUrl = editingProgramme.imageUrl || '';
      const previousMedia = getProgrammeMediaItems(editingProgramme);
      const selectedGalleryMedia = editGallerySelection.map((url) => ({
        url,
        mediaType: 'image',
        publicId: null,
      }));
      const imageUrl = uploadedMedia.length > 0
        ? uploadedMedia.find((media) => media.mediaType === 'image')?.publicUrl || data.imageUrl
        : data.imageUrl;
      const mediaChanged =
        uploadedMedia.length > 0 || imageUrl !== previousImageUrl || editGallerySelectionChanged;
      const mediaGallery = uploadedMedia.length > 0
        ? uploadedMedia.map(({ publicUrl, publicId, mediaType }) => ({
            url: publicUrl,
            publicId,
            mediaType,
          }))
        : editGallerySelectionChanged
          ? selectedGalleryMedia.length > 0
            ? selectedGalleryMedia
            : [{ url: imageUrl, mediaType: getMediaTypeFromUrl(imageUrl), publicId: null }]
        : mediaChanged
          ? [{ url: imageUrl, mediaType: getMediaTypeFromUrl(imageUrl), publicId: null }]
          : previousMedia;
      const primaryImage = mediaGallery.find((item) => item.mediaType === 'image');
      const updated = await updateProgramme(editingProgramme.id, {
        ...editingProgramme,
        ...data,
        parentId: data.parentId || null,
        displayOrder: Number(data.displayOrder ?? 0),
        details: (data.details || '').trim(),
        imageUrl,
        mediaType: primaryImage?.mediaType || getMediaTypeFromUrl(imageUrl),
        cloudinaryPublicId: primaryImage?.publicId || null,
        mediaGallery,
      });
      dispatch({
        type: 'UPDATE_PROGRAMME',
        payload: updated,
      });
      if (typeof reloadSiteData === 'function') {
        reloadSiteData();
      }
      showSuccess(`Programme "${data.title}" updated in database!`, 'Updated');
      setEditingProgramme(null);
      setEditMediaFiles([]);
      setEditGallerySelection([]);
      setEditGallerySelectionChanged(false);
      if (mediaChanged) {
        const newPublicIds = new Set(uploadedMedia.map((media) => media.publicId).filter(Boolean));
        for (const media of previousMedia) {
          if (!media.publicId || newPublicIds.has(media.publicId)) continue;
          try {
            await deleteCloudinaryMedia(media.publicId, media.mediaType);
          } catch (cleanupError) {
            showError(`Programme updated, but previous uploaded media could not be removed: ${cleanupError.message}`);
          }
        }
      }
    } catch (err) {
      let message = err.message || 'Failed to update programme in database';
      for (const media of uploadedMedia) {
        if (media.publicId) {
          try {
            await deleteCloudinaryMedia(media.publicId, media.mediaType);
          } catch (cleanupError) {
            message += ` Cleanup also failed: ${cleanupError.message}`;
          }
        }
      }
      showError(message, 'Error');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleTogglePublish = async (prog) => {
    try {
      const newStatus = prog.status === 'active' ? 'draft' : 'active';
      const updated = await updateProgramme(prog.id, { ...prog, status: newStatus });
      dispatch({
        type: 'UPDATE_PROGRAMME',
        payload: updated,
      });
      if (typeof reloadSiteData === 'function') {
        reloadSiteData();
      }
      showSuccess(
        newStatus === 'active'
          ? `"${prog.title}" is now Published & Active on public site.`
          : `"${prog.title}" has been set to Draft (Unpublished).`,
        newStatus === 'active' ? 'Published' : 'Unpublished'
      );
    } catch (err) {
      showError(err.message || 'Failed to change status in database');
    }
  };

  const handleToggleArchive = async (prog) => {
    try {
      const newStatus = prog.status === 'archived' ? 'active' : 'archived';
      const updated = await updateProgramme(prog.id, { ...prog, status: newStatus });
      dispatch({
        type: 'UPDATE_PROGRAMME',
        payload: updated,
      });
      if (typeof reloadSiteData === 'function') {
        reloadSiteData();
      }
      showSuccess(
        newStatus === 'active'
          ? `"${prog.title}" has been restored to Active.`
          : `"${prog.title}" moved to Archived.`,
        newStatus === 'active' ? 'Restored' : 'Archived'
      );
    } catch (err) {
      showError(err.message || 'Failed to update archive status');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteProgramme(deleteTarget.id);
      dispatch({ type: 'DELETE_PROGRAMME', payload: deleteTarget.id });
      if (typeof reloadSiteData === 'function') {
        reloadSiteData();
      }
      showSuccess(`Programme "${deleteTarget.title}" permanently deleted from database.`, 'Deleted');
      setDeleteTarget(null);
    } catch (err) {
      showError(err.message || 'Failed to delete programme from database');
    } finally {
      setIsDeleting(false);
    }
  };

  const inputClasses =
    'w-full px-3.5 py-2 text-sm bg-white border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary';

  return (
    <div>
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-500"></span>
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
              Verticals Management
            </span>
          </div>
          <h1 className="text-2xl font-bold text-primary-dark">Development Programmes</h1>
          <p className="text-sm text-gray-500 mt-1">
            Create, edit, publish, or archive community service verticals across Dharmapuri.
          </p>
        </div>

        <button
          onClick={() => {
            const topSiblings = (programmes || []).filter((p) => !p.parentId);
            const nextOrder =
              topSiblings.length > 0
                ? Math.max(...topSiblings.map((s) => Number(s.displayOrder ?? 0))) + 1
                : 0;
            createForm.reset({
              title: '',
              titleTamil: '',
              category: 'Education',
              icon: 'GraduationCap',
              imageUrl: PRESET_IMAGES[0].url,
              description: '',
              details: '',
              parentId: '',
              displayOrder: nextOrder,
              status: 'active',
            });
            setCreateMediaFiles([]);
            setCreateGallerySelection([]);
            setCreateModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-primary hover:bg-primary-dark text-white text-xs font-semibold rounded-xl shadow-xs transition-colors cursor-pointer"
        >
          <Plus size={16} />
          <span>New Programme</span>
        </button>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="bg-white border border-stone-200 rounded-2xl p-4 mb-6 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Status Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {[
              { id: 'all', label: 'All Programmes', count: counts.all },
              { id: 'active', label: 'Active / Published', count: counts.active },
              { id: 'draft', label: 'Draft', count: counts.draft },
              { id: 'archived', label: 'Archived', count: counts.archived },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterStatus(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
                  filterStatus === tab.id
                    ? 'bg-primary text-white shadow-2xs'
                    : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                    filterStatus === tab.id ? 'bg-white/25 text-white' : 'bg-stone-200 text-stone-700'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div className="relative min-w-[240px]">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search programmes..."
              className="w-full pl-9 pr-3.5 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          </div>
        </div>
      </div>

      {/* Programmes Table */}
      {filteredProgrammes.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-12 text-center shadow-2xs">
          <FolderKanban size={40} className="mx-auto text-stone-300 mb-3" />
          <h3 className="text-base font-bold text-stone-700">No programmes found</h3>
          <p className="text-xs text-stone-500 mt-1 max-w-sm mx-auto">
            {searchQuery
              ? `No records matching "${searchQuery}". Clear your search query or filter.`
              : 'No programmes exist under this category.'}
          </p>
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="mt-4 px-3.5 py-1.5 text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              Clear search filter
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-stone-50 border-b border-stone-200 text-[11px] font-bold text-stone-500 uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Programme Details</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">Order</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredProgrammes.map((prog) => {
                  const depth = prog._depth || 0;
                  const parentProg = prog.parentId ? programmeById.get(prog.parentId) : null;
                  return (
                    <tr
                      key={prog.id}
                      className={`hover:bg-stone-50/70 transition-colors ${
                        depth > 0 ? 'bg-stone-50/40' : ''
                      }`}
                    >
                      <td className="px-5 py-4">
                        <div
                          className="flex items-center gap-3.5"
                          style={{ paddingLeft: `${Math.min(depth, 4) * 24}px` }}
                        >
                          {depth > 0 && (
                            <CornerDownRight
                              size={16}
                              className="text-emerald-700 shrink-0"
                            />
                          )}
                          <MediaPreview
                            src={prog.imageUrl}
                            alt={prog.title}
                            mediaType={prog.mediaType}
                            className="h-12 w-12 rounded-xl object-cover shrink-0 border border-stone-200 bg-stone-100"
                            onError={(e) => {
                              e.currentTarget.src =
                                'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=800&auto=format&fit=crop&q=80';
                            }}
                          />
                          <div className="min-w-0 max-w-md">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-bold text-primary-dark truncate text-sm">
                                {prog.title}
                              </p>
                              {parentProg && (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                  Child of {parentProg.title}
                                </span>
                              )}
                            </div>
                            {prog.titleTamil && (
                              <p className="text-xs text-emerald-800 font-tamil font-medium truncate">
                                {prog.titleTamil}
                              </p>
                            )}
                            <p className="text-xs text-stone-500 line-clamp-1 mt-0.5">
                              {prog.description}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-4 whitespace-nowrap">
                        <span className="inline-block px-2.5 py-1 rounded-lg text-xs font-semibold bg-stone-100 text-stone-700">
                          {prog.category}
                        </span>
                      </td>

                      <td className="px-4 py-4 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-700 text-xs font-bold">
                            #{Number(prog.displayOrder ?? 0)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleMoveOrder(prog, -1)}
                            className="p-1 text-stone-400 hover:text-stone-800 hover:bg-stone-100 rounded-md transition-colors cursor-pointer"
                            title="Move Up"
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveOrder(prog, 1)}
                            className="p-1 text-stone-400 hover:text-stone-800 hover:bg-stone-100 rounded-md transition-colors cursor-pointer"
                            title="Move Down"
                          >
                            <ArrowDown size={13} />
                          </button>
                        </div>
                      </td>

                      <td className="px-4 py-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                            prog.status === 'active'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : prog.status === 'draft'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-stone-100 text-stone-600 border border-stone-200'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              prog.status === 'active'
                                ? 'bg-emerald-600'
                                : prog.status === 'draft'
                                ? 'bg-amber-500'
                                : 'bg-stone-400'
                            }`}
                          />
                          <span className="capitalize">{prog.status}</span>
                        </span>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Add Child Programme */}
                          <button
                            type="button"
                            onClick={() => handleOpenCreateChild(prog)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
                            title={`Add child programme under "${prog.title}"`}
                          >
                            <Plus size={12} />
                            <span>Child</span>
                          </button>

                          {/* View Preview */}
                          <button
                            type="button"
                            onClick={() => setViewingProgramme(prog)}
                            className="p-1.5 text-stone-500 hover:text-stone-800 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
                            title="Preview Programme Card"
                          >
                            <Eye size={16} />
                          </button>

                          {/* Edit */}
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(prog)}
                            className="p-1.5 text-stone-500 hover:text-primary hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
                            title="Edit Programme Details"
                          >
                            <Edit size={16} />
                          </button>

                          {/* Publish/Unpublish toggle */}
                          <button
                            type="button"
                            onClick={() => handleTogglePublish(prog)}
                            className={`px-2 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                              prog.status === 'active'
                                ? 'text-amber-700 hover:bg-amber-50 border border-amber-200'
                                : 'text-emerald-700 hover:bg-emerald-50 border border-emerald-200'
                            }`}
                            title={prog.status === 'active' ? 'Set to Draft' : 'Publish to Live Site'}
                          >
                            {prog.status === 'active' ? 'Unpublish' : 'Publish'}
                          </button>

                          {/* Archive toggle */}
                          <button
                            type="button"
                            onClick={() => handleToggleArchive(prog)}
                            className="p-1.5 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
                            title={prog.status === 'archived' ? 'Restore Programme' : 'Archive Programme'}
                          >
                            <Archive size={16} />
                          </button>

                          {/* Delete */}
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(prog)}
                            className="p-1.5 text-stone-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            title="Delete Programme"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CREATE PROGRAMME MODAL */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-xl border border-stone-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-stone-100">
              <h3 className="text-base font-bold text-primary-dark">Create Development Programme</h3>
              <button
                disabled={uploadingMedia}
                onClick={() => {
                  setCreateModalOpen(false);
                  setCreateMediaFiles([]);
                }}
                className="text-stone-400 hover:text-stone-600 p-1 rounded-lg"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={createForm.handleSubmit(handleCreateSubmit, handleFormValidationError)}
              className="mt-4 space-y-4"
            >
              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Programme Title (English) *
                </label>
                <input
                  {...createForm.register('title')}
                  className={inputClasses}
                  placeholder="e.g. Village Youth Vocational Center"
                />
                {createForm.formState.errors.title && (
                  <p className="text-xs text-red-500 mt-1">
                    {createForm.formState.errors.title.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Programme Title (Tamil)
                </label>
                <input
                  {...createForm.register('titleTamil')}
                  className={`${inputClasses} font-tamil`}
                  placeholder="e.g. கிராம இளைஞர் திறன் பயிற்சி"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Category *
                  </label>
                  <select {...createForm.register('category')} className={inputClasses}>
                    <option value="Education">Education</option>
                    <option value="Livelihood Development and Women Empowerment">Livelihood Development and Women Empowerment</option>
                    <option value="Drug-Free Communities and Sports Development">Drug-Free Communities and Sports Development</option>
                    <option value="Environmental Protection and Renewable Energy">Environmental Protection and Renewable Energy</option>
                    <option value="Sanitation and Healthcare">Sanitation and Healthcare</option>
                    <option value="Community Water Management">Community Water Management</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Status
                  </label>
                  <select {...createForm.register('status')} className={inputClasses}>
                    <option value="active">Active (Published)</option>
                    <option value="draft">Draft (Unpublished)</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Parent Programme (Optional)
                  </label>
                  <select {...createForm.register('parentId')} className={inputClasses}>
                    <option value="">None (Top-level Programme)</option>
                    {hierarchicalProgrammes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {'— '.repeat(p._depth || 0)}
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Display Order
                  </label>
                  <input
                    type="number"
                    min="0"
                    {...createForm.register('displayOrder', { valueAsNumber: true })}
                    className={inputClasses}
                    placeholder="0"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Short Description *
                </label>
                <textarea
                  {...createForm.register('description')}
                  rows={3}
                  className={inputClasses}
                  placeholder="Summarize the programme mission, beneficiaries, and ongoing village activities..."
                />
                {createForm.formState.errors.description && (
                  <p className="text-xs text-red-500 mt-1">
                    {createForm.formState.errors.description.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Detailed Description (Neat Narrative)
                </label>
                <textarea
                  {...createForm.register('details')}
                  rows={3}
                  className={inputClasses}
                  placeholder="Optional detailed notes, goals, and village-level execution details..."
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                  Carousel Images from Gallery (up to 4)
                </label>
                {galleryImages.length > 0 ? (
                  <div className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {galleryImages.map((item) => {
                      const url = item.imageUrl || item.image_url;
                      const selectedIndex = createGallerySelection.indexOf(url);
                      return (
                        <button
                          key={item.id || url}
                          type="button"
                          onClick={() => toggleCreateGalleryImage(url)}
                          disabled={uploadingMedia}
                          aria-pressed={selectedIndex >= 0}
                          aria-label={`${selectedIndex >= 0 ? 'Remove' : 'Add'} ${item.title || 'gallery image'} ${selectedIndex >= 0 ? `at position ${selectedIndex + 1}` : 'to carousel'}`}
                          className={`relative aspect-square overflow-hidden rounded-lg border-2 text-left transition-all ${
                            selectedIndex >= 0
                              ? 'border-primary ring-2 ring-primary/30'
                              : 'border-transparent opacity-75 hover:opacity-100'
                          }`}
                        >
                          <img src={url} alt={item.title || 'Gallery image'} className="h-full w-full object-cover" />
                          {selectedIndex >= 0 && (
                            <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">
                              {selectedIndex + 1}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mb-3 rounded-lg bg-stone-50 p-3 text-xs text-stone-500">
                    No published gallery images are available yet.
                  </p>
                )}
                <p className="mb-2 text-xs text-stone-500">
                  Select up to four published gallery images. They will rotate automatically on the programme page.
                </p>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                  Or choose a single preset photo
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-2">
                  {PRESET_IMAGES.map((img) => (
                    <button
                      key={img.name}
                      type="button"
                      onClick={() => {
                        setCreateMediaFiles([]);
                        setCreateGallerySelection([]);
                        createForm.setValue('imageUrl', img.url, { shouldDirty: true, shouldValidate: true });
                      }}
                      disabled={uploadingMedia}
                      className={`relative aspect-square rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                        createForm.watch('imageUrl') === img.url
                          ? 'border-primary ring-2 ring-primary/30'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                      title={img.name}
                    >
                      <img src={img.url} alt={img.name} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
                <div className="mb-3 flex items-center gap-3">
                  <div className="h-24 w-36 shrink-0 overflow-hidden rounded-lg border border-stone-200 bg-stone-100">
                    {createMediaFiles.length > 0 ? (
                      <MediaPreview
                        src={createMediaPreviews[0]}
                        mediaType={getGalleryMediaType(createMediaFiles[0])}
                        alt="Selected programme media preview"
                        controls
                        className="h-full w-full object-cover"
                      />
                    ) : createForm.watch('imageUrl') ? (
                      <MediaPreview
                        src={createForm.watch('imageUrl')}
                        mediaType={getMediaTypeFromUrl(createForm.watch('imageUrl'))}
                        alt="Programme media preview"
                        controls
                        className="h-full w-full object-cover"
                      />
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className={`inline-flex items-center gap-2 rounded-lg bg-stone-100 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-200 ${uploadingMedia ? 'cursor-wait opacity-60' : 'cursor-pointer'}`}>
                      <Upload size={14} />
                      {createMediaFiles.length > 0 ? 'Replace selected media' : 'Upload images and video'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                        onChange={handleCreateMediaSelection}
                        multiple
                        disabled={uploadingMedia}
                        className="sr-only"
                      />
                    </label>
                    {createMediaFiles.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setCreateMediaFiles([])}
                        disabled={uploadingMedia}
                        className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                      >
                        <X size={14} />
                        Clear selection
                      </button>
                    )}
                  </div>
                </div>
                {createMediaFiles.length > 1 && (
                  <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
                    {createMediaFiles.map((file, index) => (
                      <div key={`${file.name}-${index}`} className="h-16 w-20 shrink-0 overflow-hidden rounded-lg border border-stone-200">
                        <MediaPreview
                          src={createMediaPreviews[index]}
                          mediaType={getGalleryMediaType(file)}
                          alt={`Selected programme media ${index + 1}`}
                          controls
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                )}
                <p className="mb-2 text-xs text-stone-500">
                  Select multiple images and an optional video. These replace the current media set.
                  {createMediaFiles.length > 0
                    ? ` Selected ${createMediaFiles.length} file(s): ${createMediaFiles.map((file) => file.name).join(', ')}`
                    : ''}
                </p>
                <input
                  {...createForm.register('imageUrl', {
                    onChange: () => {
                      setCreateMediaFiles([]);
                      setCreateGallerySelection([]);
                    },
                  })}
                  className={inputClasses}
                  placeholder="Enter image or video URL"
                  disabled={uploadingMedia}
                />
              </div>

              <div className="pt-4 border-t border-stone-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (uploadingMedia) return;
                    setCreateModalOpen(false);
                    setCreateMediaFiles([]);
                    setCreateGallerySelection([]);
                  }}
                  disabled={uploadingMedia}
                  className="px-4 py-2 text-xs font-semibold text-stone-600 bg-stone-100 hover:bg-stone-200 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadingMedia}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-primary hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  {uploadingMedia && <Loader2 size={14} className="animate-spin" />}
                  <span>{uploadingMedia ? (createMediaFiles.length > 0 ? 'Uploading & creating...' : 'Creating...') : 'Create Programme'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT PROGRAMME MODAL */}
      {editingProgramme && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-xl border border-stone-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-stone-100">
              <h3 className="text-base font-bold text-primary-dark">Edit Programme Details</h3>
              <button
                disabled={uploadingMedia}
                onClick={() => setEditingProgramme(null)}
                className="text-stone-400 hover:text-stone-600 p-1 rounded-lg"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={editForm.handleSubmit(handleEditSubmit, handleFormValidationError)}
              className="mt-4 space-y-4"
            >
              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Programme Title (English) *
                </label>
                <input {...editForm.register('title')} className={inputClasses} />
                {editForm.formState.errors.title && (
                  <p className="text-xs text-red-500 mt-1">
                    {editForm.formState.errors.title.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Programme Title (Tamil)
                </label>
                <input {...editForm.register('titleTamil')} className={`${inputClasses} font-tamil`} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Category *
                  </label>
                  <select {...editForm.register('category')} className={inputClasses}>
                    <option value="Education">Education</option>
                    <option value="Livelihood Development and Women Empowerment">Livelihood Development and Women Empowerment</option>
                    <option value="Drug-Free Communities and Sports Development">Drug-Free Communities and Sports Development</option>
                    <option value="Environmental Protection and Renewable Energy">Environmental Protection and Renewable Energy</option>
                    <option value="Sanitation and Healthcare">Sanitation and Healthcare</option>
                    <option value="Community Water Management">Community Water Management</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Status
                  </label>
                  <select {...editForm.register('status')} className={inputClasses}>
                    <option value="active">Active (Published)</option>
                    <option value="draft">Draft (Unpublished)</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Parent Programme (Optional)
                  </label>
                  <select {...editForm.register('parentId')} className={inputClasses}>
                    <option value="">None (Top-level Programme)</option>
                    {hierarchicalProgrammes
                      .filter((p) => !disallowedEditParentIds.has(p.id))
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {'— '.repeat(p._depth || 0)}
                          {p.title}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Display Order
                  </label>
                  <input
                    type="number"
                    min="0"
                    {...editForm.register('displayOrder', { valueAsNumber: true })}
                    className={inputClasses}
                    placeholder="0"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Short Description *
                </label>
                <textarea {...editForm.register('description')} rows={3} className={inputClasses} />
                {editForm.formState.errors.description && (
                  <p className="text-xs text-red-500 mt-1">
                    {editForm.formState.errors.description.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Detailed Description (Neat Narrative)
                </label>
                <textarea
                  {...editForm.register('details')}
                  rows={3}
                  className={inputClasses}
                  placeholder="Optional detailed notes, goals, and village-level execution details..."
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                  Carousel Images from Gallery (up to 4)
                </label>
                {galleryImages.length > 0 ? (
                  <div className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {galleryImages.map((item) => {
                      const url = item.imageUrl || item.image_url;
                      const selectedIndex = editGallerySelection.indexOf(url);
                      return (
                        <button
                          key={item.id || url}
                          type="button"
                          onClick={() => toggleEditGalleryImage(url)}
                          disabled={uploadingMedia}
                          aria-pressed={selectedIndex >= 0}
                          aria-label={`${selectedIndex >= 0 ? 'Remove' : 'Add'} ${item.title || 'gallery image'} ${selectedIndex >= 0 ? `at position ${selectedIndex + 1}` : 'to carousel'}`}
                          className={`relative aspect-square overflow-hidden rounded-lg border-2 text-left transition-all ${
                            selectedIndex >= 0
                              ? 'border-primary ring-2 ring-primary/30'
                              : 'border-transparent opacity-75 hover:opacity-100'
                          }`}
                        >
                          <img src={url} alt={item.title || 'Gallery image'} className="h-full w-full object-cover" />
                          {selectedIndex >= 0 && (
                            <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">
                              {selectedIndex + 1}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mb-3 rounded-lg bg-stone-50 p-3 text-xs text-stone-500">
                    No published gallery images are available yet.
                  </p>
                )}
                <p className="mb-2 text-xs text-stone-500">
                  Select up to four published gallery images. They will rotate automatically on the programme page.
                </p>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                  Or choose a single preset photo
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-2">
                  {PRESET_IMAGES.map((img) => (
                    <button
                      key={img.name}
                      type="button"
                      onClick={() => {
                        setEditMediaFiles([]);
                        setEditGallerySelection([]);
                        setEditGallerySelectionChanged(true);
                        editForm.setValue('imageUrl', img.url, { shouldDirty: true, shouldValidate: true });
                      }}
                      disabled={uploadingMedia}
                      className={`relative aspect-square rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                        editForm.watch('imageUrl') === img.url
                          ? 'border-primary ring-2 ring-primary/30'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img src={img.url} alt={img.name} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
                <div className="mb-3 flex items-center gap-3">
                  <div className="h-24 w-36 shrink-0 overflow-hidden rounded-lg border border-stone-200 bg-stone-100">
                    {(editMediaFiles.length > 0 || editForm.watch('imageUrl')) && (
                      <MediaPreview
                        src={editMediaPreviews[0] || editForm.watch('imageUrl')}
                        mediaType={
                          editMediaFiles.length > 0
                            ? getGalleryMediaType(editMediaFiles[0])
                            : getMediaTypeFromUrl(editForm.watch('imageUrl'))
                        }
                        alt="Programme media preview"
                        controls
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className={`inline-flex items-center gap-2 rounded-lg bg-stone-100 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-200 ${uploadingMedia ? 'cursor-wait opacity-60' : 'cursor-pointer'}`}>
                      <Upload size={14} />
                      {editMediaFiles.length > 0 ? 'Replace selected media' : 'Upload images and video'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                        onChange={handleEditMediaSelection}
                        multiple
                        disabled={uploadingMedia}
                        className="sr-only"
                      />
                    </label>
                    {editMediaFiles.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setEditMediaFiles([])}
                        disabled={uploadingMedia}
                        className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                      >
                        <X size={14} />
                        Clear selection
                      </button>
                    )}
                  </div>
                </div>
                {editMediaFiles.length > 1 && (
                  <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
                    {editMediaFiles.map((file, index) => (
                      <div key={`${file.name}-${index}`} className="h-16 w-20 shrink-0 overflow-hidden rounded-lg border border-stone-200">
                        <MediaPreview
                          src={editMediaPreviews[index]}
                          mediaType={getGalleryMediaType(file)}
                          alt={`Selected programme media ${index + 1}`}
                          controls
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                )}
                <p className="mb-2 text-xs text-stone-500">
                  Select multiple images and an optional video. New uploads replace the existing media set.
                  {editMediaFiles.length > 0
                    ? ` Selected ${editMediaFiles.length} file(s): ${editMediaFiles.map((file) => file.name).join(', ')}`
                    : ` Current media: ${getProgrammeMediaItems(editingProgramme).length} file(s).`}
                </p>
                <input
                  {...editForm.register('imageUrl', {
                    onChange: () => {
                      setEditMediaFiles([]);
                      setEditGallerySelection([]);
                      setEditGallerySelectionChanged(true);
                    },
                  })}
                  className={inputClasses}
                  placeholder="Enter image or video URL"
                  disabled={uploadingMedia}
                />
              </div>

              <div className="pt-4 border-t border-stone-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingProgramme(null)}
                  disabled={uploadingMedia}
                  className="px-4 py-2 text-xs font-semibold text-stone-600 bg-stone-100 hover:bg-stone-200 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadingMedia}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-primary hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  {uploadingMedia && <Loader2 size={14} className="animate-spin" />}
                  <span>{uploadingMedia ? (editMediaFiles.length > 0 ? 'Uploading & saving...' : 'Saving...') : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW / PREVIEW MODAL */}
      {viewingProgramme && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-stone-200">
            <div className="relative h-48 bg-stone-100">
              <MediaPreview
                src={viewingProgramme.imageUrl}
                alt={viewingProgramme.title}
                mediaType={viewingProgramme.mediaType}
                controls
                className="w-full h-full object-cover"
              />
              <button
                onClick={() => setViewingProgramme(null)}
                className="absolute top-3 right-3 p-1.5 bg-black/50 hover:bg-black/70 text-white rounded-full transition-colors"
              >
                <X size={16} />
              </button>
              <div className="absolute bottom-3 left-3 flex items-center gap-2">
                <span className="px-2.5 py-1 text-xs font-bold bg-white text-primary-dark rounded-lg shadow-xs">
                  {viewingProgramme.category}
                </span>
                <span className="px-2.5 py-1 text-xs font-bold bg-[#173B2A] text-white rounded-lg uppercase tracking-wider">
                  {viewingProgramme.status}
                </span>
              </div>
            </div>

            <div className="p-6">
              <h3 className="text-xl font-bold text-primary-dark">{viewingProgramme.title}</h3>
              {viewingProgramme.titleTamil && (
                <p className="text-sm font-semibold text-emerald-800 font-tamil mt-0.5">
                  {viewingProgramme.titleTamil}
                </p>
              )}
              <p className="text-sm text-stone-600 mt-3 leading-relaxed">
                {viewingProgramme.description}
              </p>

              <div className="mt-6 pt-4 border-t border-stone-100 flex items-center justify-between">
                <span className="text-xs text-stone-400">
                  ID: <code className="text-stone-600">{viewingProgramme.id}</code>
                </span>
                <button
                  type="button"
                  onClick={() => setViewingProgramme(null)}
                  className="px-4 py-2 text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl transition-colors cursor-pointer"
                >
                  Close Preview
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM DELETE MODAL */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Programme"
        message={`Are you sure you want to delete "${deleteTarget?.title}"? This record will be permanently removed from the Supabase database.`}
        confirmText="Delete Programme"
        isLoading={isDeleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => !isDeleting && setDeleteTarget(null)}
      />
    </div>
  );
}
