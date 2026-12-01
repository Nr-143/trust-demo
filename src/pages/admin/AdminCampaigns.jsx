import { useState, useMemo, useEffect } from 'react';
import { useSite, useSiteDispatch, useDonationModal } from '../../context/SiteContext';
import { useToast } from '../../context/ToastContext';
import {
  createCampaign,
  updateCampaign,
  deleteCampaign,
  deleteCloudinaryMedia,
  uploadGalleryMedia,
  saveSiteContent,
} from '../../services/supabaseService';
import { getGalleryMediaType } from '../../services/mediaProcessing';
import {
  Megaphone,
  Plus,
  Search,
  Edit,
  Eye,
  Trash2,
  Archive,
  Heart,
  Calendar,
  X,
  Sparkles,
  ExternalLink,
  Globe,
  CheckCircle,
  Upload,
  Loader2,
  Save,
} from 'lucide-react';
import { formatCurrency, formatDate } from '../../utils/helpers';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import ConfirmModal from '../../components/common/ConfirmModal';

const campaignFormSchema = z.object({
  title: z.string().min(3, 'Campaign title is required'),
  slug: z.string().optional(),
  category: z.string().min(2, 'Category is required'),
  description: z.string().min(10, 'Short description must be at least 10 characters'),
  fullDescription: z.string().optional(),
  goalAmount: z.coerce.number().positive('Goal amount must be greater than zero'),
  raisedAmount: z.coerce.number().min(0, 'Raised amount cannot be negative').default(0),
  donorsCount: z.coerce.number().int().min(0).default(0),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  imageUrl: z.string().optional(),
  status: z.enum(['active', 'completed', 'archived', 'draft']).default('active'),
  publicationStatus: z.enum(['published', 'draft', 'archived', 'completed']).default('published'),
  location: z.string().optional(),
});

// Assets available locally and rural presets
const ASSET_PRESETS = [
  { name: 'Water Well & Tank', url: 'https://images.unsplash.com/photo-1541252260730-0412e8e2108e?w=800&auto=format&fit=crop&q=80' },
  { name: 'Village Education', url: 'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=800&auto=format&fit=crop&q=80' },
  { name: 'Tree Plantation', url: 'https://images.unsplash.com/photo-1466692476868-aef1dfb1e735?w=800&auto=format&fit=crop&q=80' },
  { name: 'Solar Panels', url: 'https://images.unsplash.com/photo-1509391365360-2e959784a276?w=800&auto=format&fit=crop&q=80' },
  { name: 'Community Medical', url: 'https://images.unsplash.com/photo-1576765608535-5f04d1e3f289?w=800&auto=format&fit=crop&q=80' },
  { name: 'NGO Emblem Logo', url: '/images/originalLogo.jpeg' },
  { name: 'NGO Full Banner', url: '/images/originalLogo.jpeg' },
];

export default function AdminCampaigns() {
  const { campaigns, programmes, donationPledges, demoDonations, siteInfo, reloadSiteData } = useSite();
  const dispatch = useSiteDispatch();
  const { openDonationModal } = useDonationModal();
  const { showSuccess, showError } = useToast();

  const pledgesList = donationPledges || demoDonations || [];
  const [activeTab, setActiveTab] = useState('campaigns'); // 'campaigns' | 'donations'
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState(null);
  const [viewingCampaign, setViewingCampaign] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [createImageFile, setCreateImageFile] = useState(null);
  const [createImagePreview, setCreateImagePreview] = useState('');
  const [editImageFile, setEditImageFile] = useState(null);
  const [editImagePreview, setEditImagePreview] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [campaignsSubtitle, setCampaignsSubtitle] = useState(siteInfo?.campaignsSubtitle || '');
  const [savingSubtitle, setSavingSubtitle] = useState(false);

  useEffect(() => {
    setCampaignsSubtitle(siteInfo?.campaignsSubtitle || '');
  }, [siteInfo?.campaignsSubtitle]);

  useEffect(() => {
    if (!createImagePreview) return undefined;
    return () => URL.revokeObjectURL(createImagePreview);
  }, [createImagePreview]);

  useEffect(() => {
    if (!editImagePreview) return undefined;
    return () => URL.revokeObjectURL(editImagePreview);
  }, [editImagePreview]);

  const programmeCategories = useMemo(() => {
    const seen = new Set();
    const titles = [];
    (programmes || []).forEach((p) => {
      if (p.status === 'archived') return;
      const title = (p.title || '').trim();
      if (title && !seen.has(title)) {
        seen.add(title);
        titles.push(title);
      }
    });
    return titles;
  }, [programmes]);

  // Forms
  const createForm = useForm({
    resolver: zodResolver(campaignFormSchema),
    defaultValues: {
      title: '',
      slug: '',
      category: '',
      description: '',
      fullDescription: '',
      goalAmount: 250000,
      raisedAmount: 0,
      donorsCount: 0,
      startDate: new Date().toISOString().slice(0, 10),
      endDate: '2027-03-31',
      imageUrl: ASSET_PRESETS[0].url,
      status: 'active',
      publicationStatus: 'published',
      location: 'Dharmapuri Rural Taluks',
    },
  });

  const editForm = useForm({
    resolver: zodResolver(campaignFormSchema),
  });

  // Filtered campaigns
  const filteredCampaigns = useMemo(() => {
    return (campaigns || []).filter((c) => {
      const matchesSearch =
        (c.title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.slug || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.category || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.description || '').toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStatus =
        statusFilter === 'all' ||
        c.status === statusFilter ||
        c.publicationStatus === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [campaigns, searchQuery, statusFilter]);

  // Aggregate metrics
  const totalGoal = (campaigns || []).reduce((sum, c) => sum + (Number(c.goalAmount) || 0), 0);
  const totalRaised = (campaigns || []).reduce((sum, c) => sum + (Number(c.raisedAmount) || 0), 0);
  const overallPercent = totalGoal > 0 ? Math.min(100, Math.round((totalRaised / totalGoal) * 100)) : 0;
  const totalDonors = (campaigns || []).reduce((sum, c) => sum + (Number(c.donorsCount) || 0), 0);

  // Handlers
  const handleOpenEdit = (campaign) => {
    setEditingCampaign(campaign);
    setEditImageFile(null);
    setEditImagePreview('');
    editForm.reset({
      title: campaign.title || '',
      slug: campaign.slug || '',
      category: campaign.category || 'Rural Cause',
      description: campaign.shortDescription || campaign.description || '',
      fullDescription: campaign.fullDescription || campaign.description || '',
      goalAmount: campaign.goalAmount || 100000,
      raisedAmount: campaign.raisedAmount || 0,
      donorsCount: campaign.donorsCount || 0,
      startDate: campaign.startDate || '2026-01-01',
      endDate: campaign.endDate || '2027-03-31',
      imageUrl: campaign.imageUrl || '',
      status: campaign.status || 'active',
      publicationStatus:
        campaign.status === 'completed'
          ? 'completed'
          : campaign.publicationStatus || 'published',
      location: campaign.location || 'Palacode Taluk',
    });
  };

  const handleCreateImageSelection = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (getGalleryMediaType(file) !== 'image') {
      showError('Choose a JPEG, PNG, or WebP image file.');
      return;
    }
    setCreateImagePreview(URL.createObjectURL(file));
    setCreateImageFile(file);
  };

  const clearCreateImage = () => {
    setCreateImageFile(null);
    setCreateImagePreview('');
    createForm.setValue('imageUrl', '', { shouldDirty: true, shouldValidate: true });
  };

  const handleCreateSubmit = async (data) => {
    let uploadedMedia = null;
    try {
      setUploadingImage(true);
      if (createImageFile) {
        uploadedMedia = await uploadGalleryMedia(createImageFile);
      }
      const isCompleted = data.publicationStatus === 'completed';
      const normalizedStatus = isCompleted
        ? 'completed'
        : data.publicationStatus === 'published'
        ? 'active'
        : data.publicationStatus === 'draft'
        ? 'draft'
        : 'archived';
      const normalizedPubStatus = isCompleted ? 'archived' : data.publicationStatus;

      const created = await createCampaign({
        ...data,
        status: normalizedStatus,
        publicationStatus: normalizedPubStatus,
        imageUrl: uploadedMedia?.publicUrl || data.imageUrl || '',
        cloudinaryPublicId: uploadedMedia?.publicId || null,
      });
      dispatch({
        type: 'ADD_CAMPAIGN',
        payload: created,
      });
      await reloadSiteData?.();
      showSuccess(`Campaign "${data.title}" saved to database successfully!`, 'Created');
      setCreateModalOpen(false);
      createForm.reset();
      setCreateImageFile(null);
      setCreateImagePreview('');
    } catch (err) {
      let message = err.message || 'Failed to create campaign in database';
      if (uploadedMedia?.publicId) {
        try {
          await deleteCloudinaryMedia(uploadedMedia.publicId, 'image');
        } catch (cleanupError) {
          message += ` Cleanup also failed: ${cleanupError.message}`;
        }
      }
      showError(message, 'Error');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleEditSubmit = async (data) => {
    let uploadedMedia = null;
    try {
      if (!editingCampaign) return;
      setUploadingImage(true);
      if (editImageFile) {
        uploadedMedia = await uploadGalleryMedia(editImageFile);
      }

      const previousImageUrl = editingCampaign.imageUrl || '';
      const imageUrl = uploadedMedia?.publicUrl || data.imageUrl || '';
      const imageChanged = Boolean(uploadedMedia) || imageUrl !== previousImageUrl;
      const isCompleted = data.publicationStatus === 'completed';
      const normalizedStatus = isCompleted
        ? 'completed'
        : data.publicationStatus === 'published'
        ? 'active'
        : data.publicationStatus === 'draft'
        ? 'draft'
        : 'archived';
      const normalizedPubStatus = isCompleted ? 'archived' : data.publicationStatus;

      const updated = await updateCampaign(editingCampaign.id, {
        ...editingCampaign,
        ...data,
        shortDescription: data.description,
        status: normalizedStatus,
        publicationStatus: normalizedPubStatus,
        imageUrl,
        cloudinaryPublicId: uploadedMedia?.publicId
          || (imageChanged ? null : editingCampaign.cloudinaryPublicId || null),
      });
      dispatch({
        type: 'UPDATE_CAMPAIGN',
        payload: updated,
      });
      await reloadSiteData?.();
      showSuccess(`Campaign "${data.title}" updated in database!`, 'Updated');
      setEditingCampaign(null);
      setEditImageFile(null);
      setEditImagePreview('');

      if (imageChanged && editingCampaign.cloudinaryPublicId) {
        try {
          await deleteCloudinaryMedia(editingCampaign.cloudinaryPublicId, 'image');
        } catch (cleanupError) {
          showError(`Campaign updated, but the previous uploaded image could not be removed: ${cleanupError.message}`);
        }
      }
    } catch (err) {
      let message = err.message || 'Failed to update campaign in database';
      if (uploadedMedia?.publicId) {
        try {
          await deleteCloudinaryMedia(uploadedMedia.publicId, 'image');
        } catch (cleanupError) {
          message += ` Cleanup also failed: ${cleanupError.message}`;
        }
      }
      showError(message, 'Error');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleEditImageSelection = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (getGalleryMediaType(file) !== 'image') {
      showError('Choose a JPEG, PNG, or WebP image file.');
      return;
    }
    setEditImagePreview(URL.createObjectURL(file));
    setEditImageFile(file);
  };

  const clearEditImage = () => {
    setEditImageFile(null);
    setEditImagePreview('');
    editForm.setValue('imageUrl', '', { shouldDirty: true, shouldValidate: true });
  };

  const handleTogglePublish = async (camp) => {
    try {
      const isCurrentlyPublished =
        camp.publicationStatus === 'published' ||
        (!camp.publicationStatus && camp.status === 'active');

      const nextPubStatus = isCurrentlyPublished ? 'draft' : 'published';
      const nextStatus = isCurrentlyPublished ? 'draft' : 'active';

      const updated = await updateCampaign(camp.id, {
        ...camp,
        publicationStatus: nextPubStatus,
        status: nextStatus,
      });

      dispatch({
        type: 'UPDATE_CAMPAIGN',
        payload: updated,
      });

      showSuccess(
        isCurrentlyPublished
          ? `"${camp.title}" unlisted and set to Draft.`
          : `"${camp.title}" published to public listings.`,
        isCurrentlyPublished ? 'Unpublished' : 'Published'
      );
    } catch (err) {
      showError(err.message || 'Failed to toggle status in database');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteCampaign(deleteTarget.id);
      dispatch({ type: 'DELETE_CAMPAIGN', payload: deleteTarget.id });
      await reloadSiteData?.();
      showSuccess(`Campaign "${deleteTarget.title}" permanently deleted from database.`, 'Deleted');
      setDeleteTarget(null);
    } catch (err) {
      showError(err.message || 'Failed to delete campaign from database');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleFormValidationError = (formErrors) => {
    const firstError = Object.values(formErrors || {}).find((err) => err?.message);
    showError(
      firstError?.message || 'Please check the required fields before submitting.',
      'Validation Error'
    );
  };

  const handleSaveSubtitle = async (e) => {
    e.preventDefault();
    if (savingSubtitle) return;
    setSavingSubtitle(true);
    try {
      const updatedInfo = {
        ...siteInfo,
        campaignsSubtitle: campaignsSubtitle.trim(),
      };
      await saveSiteContent(updatedInfo);
      dispatch({ type: 'UPDATE_SITE_INFO', payload: updatedInfo });
      showSuccess('Public campaigns intro updated.', 'Saved');
    } catch (err) {
      showError(err.message || 'Failed to save section intro');
    } finally {
      setSavingSubtitle(false);
    }
  };

  const inputClasses =
    'w-full px-3.5 py-2 text-sm bg-white border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary';

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-500"></span>
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
              Campaign Management
            </span>
          </div>
          <h1 className="text-2xl font-bold text-primary-dark">Fundraising Campaigns</h1>
          <p className="text-sm text-gray-500 mt-1">
            Configure target amounts, funds raised, URL slugs, publication status, and descriptions.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => {
              createForm.reset({
                title: '',
                slug: '',
                category: programmeCategories[0] || '',
                description: '',
                fullDescription: '',
                goalAmount: 250000,
                raisedAmount: 0,
                donorsCount: 0,
                startDate: new Date().toISOString().slice(0, 10),
                endDate: '2027-03-31',
                imageUrl: ASSET_PRESETS[0].url,
                status: 'active',
                publicationStatus: 'published',
                location: 'Dharmapuri Rural Taluks',
              });
              setCreateModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-primary hover:bg-primary-dark text-white text-xs font-semibold rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <Plus size={16} />
            <span>New Campaign</span>
          </button>
        </div>
      </div>

      {/* Aggregate KPI Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-white border border-stone-200 rounded-2xl p-4 shadow-2xs">
          <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">Total Target</p>
          <p className="text-xl font-extrabold text-primary-dark mt-1">{formatCurrency(totalGoal)}</p>
          <p className="text-[11px] text-stone-400 mt-0.5">{campaigns.length} total initiatives</p>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-4 shadow-2xs">
          <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">Total Raised</p>
          <p className="text-xl font-extrabold text-[#176B36] mt-1">{formatCurrency(totalRaised)}</p>
          <p className="text-[11px] text-emerald-600 font-semibold mt-0.5">{overallPercent}% of total goal</p>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-4 shadow-2xs">
          <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">Total Pledges</p>
          <p className="text-xl font-extrabold text-amber-600 mt-1">{totalDonors}</p>
          <p className="text-[11px] text-stone-400 mt-0.5">Supporter records</p>
        </div>
      </div>

      {/* Main Content Tabs */}
      <div className="flex items-center gap-2 border-b border-stone-200 mb-6">
        <button
          onClick={() => setActiveTab('campaigns')}
          className={`pb-3 text-xs font-bold transition-colors cursor-pointer border-b-2 flex items-center gap-2 ${
            activeTab === 'campaigns'
              ? 'border-primary text-primary-dark'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          <Megaphone size={14} />
          <span>Active Campaigns ({campaigns.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('donations')}
          className={`pb-3 text-xs font-bold transition-colors cursor-pointer border-b-2 flex items-center gap-2 ${
            activeTab === 'donations'
              ? 'border-primary text-primary-dark'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          <Heart size={14} />
          <span>Donation Pledges ({pledgesList.length})</span>
        </button>
      </div>

      {activeTab === 'campaigns' ? (
        <>
          {/* Public Section Intro Subtitle */}
          <form
            onSubmit={handleSaveSubtitle}
            className="bg-white border border-stone-200 rounded-2xl p-4 mb-4 shadow-2xs flex flex-col sm:flex-row sm:items-end gap-3"
          >
            <div className="flex-1 min-w-0">
              <label className="block text-[11px] font-bold text-stone-600 uppercase tracking-wider mb-1">
                Public Section Intro (Leave blank to auto-list active campaign categories)
              </label>
              <input
                type="text"
                value={campaignsSubtitle}
                onChange={(e) => setCampaignsSubtitle(e.target.value)}
                placeholder="e.g. Targeted community fundraising initiatives supporting rural education and healthcare."
                className="w-full px-3.5 py-2 text-xs bg-stone-50 border border-stone-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              />
            </div>
            <button
              type="submit"
              disabled={savingSubtitle}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#176B36] hover:bg-[#173B2A] disabled:opacity-50 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer shrink-0"
            >
              {savingSubtitle ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              <span>Save Intro</span>
            </button>
          </form>

          {/* Filter Bar */}
          <div className="bg-white border border-stone-200 rounded-2xl p-4 mb-6 shadow-2xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {['all', 'active', 'published', 'completed', 'draft', 'archived'].map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-xl capitalize transition-all cursor-pointer ${
                      statusFilter === status
                        ? 'bg-primary text-white shadow-2xs'
                        : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>

              <div className="relative min-w-[240px]">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search campaigns or slugs..."
                  className="w-full pl-9 pr-3.5 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                />
              </div>
            </div>
          </div>

          {/* Campaigns Table */}
          {filteredCampaigns.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-12 text-center shadow-2xs">
              <Megaphone size={40} className="mx-auto text-stone-300 mb-3" />
              <h3 className="text-base font-bold text-stone-700">No campaigns found</h3>
              <p className="text-xs text-stone-500 mt-1">
                Try clearing search filter or launch a new campaign.
              </p>
            </div>
          ) : (
            <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-stone-50 border-b border-stone-200 text-[11px] font-bold text-stone-500 uppercase tracking-wider">
                    <tr>
                      <th className="px-5 py-3.5">Campaign & Slug</th>
                      <th className="px-4 py-3.5">Progress & Target</th>
                      <th className="px-4 py-3.5">Publication</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filteredCampaigns.map((camp) => {
                      const goal = Number(camp.goalAmount) || 0;
                      const raised = Number(camp.raisedAmount) || 0;
                      const rawPct = goal > 0 ? Math.round((raised / goal) * 100) : 0;
                      const pct = Math.min(100, rawPct);
                      const isExceeded = raised > goal;
                      const isCompleted = camp.status === 'completed';
                      const isPub =
                        !isCompleted &&
                        (camp.publicationStatus === 'published' ||
                          (!camp.publicationStatus && camp.status === 'active'));

                      const publicUrl = `/campaigns/${camp.slug || camp.id}`;

                      return (
                        <tr key={camp.id} className="hover:bg-stone-50/70 transition-colors">
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3.5">
                              {camp.imageUrl && (
                                <img
                                  src={camp.imageUrl}
                                  alt={camp.title}
                                  className="h-12 w-12 rounded-xl object-cover shrink-0 border border-stone-200 bg-stone-100"
                                />
                              )}
                              <div className="min-w-0 max-w-sm">
                                <p className="font-bold text-primary-dark truncate text-sm">
                                  {camp.title}
                                </p>
                                <div className="flex items-center gap-2 mt-0.5">
                                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-stone-100 text-stone-600">
                                    {camp.category}
                                  </span>
                                  {camp.slug && (
                                    <span className="text-[10px] font-mono text-stone-400 truncate">
                                      /{camp.slug}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-4 min-w-[200px]">
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-primary-dark">
                                  {formatCurrency(raised)}
                                </span>
                                <span className="text-stone-500">of {formatCurrency(goal)}</span>
                              </div>
                              <div className="h-2 w-full bg-stone-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${
                                    isExceeded
                                      ? 'bg-gradient-to-r from-emerald-600 to-teal-500'
                                      : 'bg-primary'
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <div className="flex items-center justify-between text-[11px] text-stone-500">
                                <span>{rawPct}% funded</span>
                                <span>{camp.donorsCount || 0} supporters</span>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                                isCompleted
                                  ? 'bg-sky-50 text-sky-700 border border-sky-200'
                                  : isPub
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : camp.publicationStatus === 'archived'
                                  ? 'bg-stone-100 text-stone-600 border border-stone-200'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isCompleted
                                    ? 'bg-sky-600'
                                    : isPub
                                    ? 'bg-emerald-600'
                                    : camp.publicationStatus === 'archived'
                                    ? 'bg-stone-500'
                                    : 'bg-amber-500'
                                }`}
                              />
                              <span>
                                {isCompleted
                                  ? 'Completed'
                                  : isPub
                                  ? 'Published'
                                  : camp.publicationStatus === 'archived'
                                  ? 'Archived'
                                  : 'Draft'}
                              </span>
                            </span>
                          </td>

                          <td className="px-4 py-4 whitespace-nowrap text-xs text-stone-600">
                            <span className="capitalize font-medium">{camp.status}</span>
                            {camp.startDate && (
                              <span className="block text-[10px] text-stone-500 mt-0.5">
                                Start: {formatDate(camp.startDate)}
                              </span>
                            )}
                            {camp.endDate && (
                              <span className="block text-[10px] text-stone-500 mt-0.5">
                                End: {formatDate(camp.endDate)}
                              </span>
                            )}
                            {isCompleted && (
                              <span className="block text-[10px] text-sky-700 font-medium mt-0.5">
                                Completed:{' '}
                                {formatDate(camp.updated_at || camp.updatedAt || camp.endDate)}
                              </span>
                            )}
                          </td>

                          <td className="px-5 py-4 whitespace-nowrap text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {/* Open Public Page */}
                              <a
                                href={publicUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="p-1.5 text-stone-500 hover:text-stone-800 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
                                title="Open Live Campaign Detail Page"
                              >
                                <ExternalLink size={15} />
                              </a>

                              {/* Edit */}
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(camp)}
                                className="p-1.5 text-stone-500 hover:text-primary hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
                                title="Edit Campaign"
                              >
                                <Edit size={16} />
                              </button>

                              {/* Publish / Unpublish */}
                              <button
                                type="button"
                                onClick={() => handleTogglePublish(camp)}
                                className={`px-2 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                                  isPub
                                    ? 'text-amber-700 hover:bg-amber-50 border border-amber-200'
                                    : 'text-emerald-700 hover:bg-emerald-50 border border-emerald-200'
                                }`}
                              >
                                {isPub ? 'Unpublish' : 'Publish'}
                              </button>

                              {/* Delete */}
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(camp)}
                                className="p-1.5 text-stone-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                title="Delete Campaign"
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
        </>
      ) : (
        /* Donations / Pledges Tab */
        <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-2xs">
          <div className="p-4 bg-stone-50 border-b border-stone-200 flex items-center justify-between">
            <h3 className="text-xs font-bold text-stone-700 uppercase tracking-wider">
              Verified Supporter Pledges & Inquiries
            </h3>
            <span className="text-xs text-stone-500">
              {pledgesList.length} records saved in Supabase
            </span>
          </div>

          {!pledgesList || pledgesList.length === 0 ? (
            <div className="p-10 text-center text-xs text-stone-500">
              No supporter pledges recorded yet. Pledges submitted from campaign detail pages will appear here.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-stone-50/50 border-b border-stone-100 text-[11px] font-bold text-stone-500 uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-3">Supporter Name</th>
                    <th className="px-4 py-3">Phone / WhatsApp</th>
                    <th className="px-4 py-3">PAN Number</th>
                    <th className="px-4 py-3">Campaign Pledged</th>
                    <th className="px-4 py-3">Pledge Amount</th>
                    <th className="px-4 py-3">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {pledgesList.map((d) => (
                    <tr key={d.id} className="hover:bg-stone-50/50">
                      <td className="px-5 py-3 font-semibold text-primary-dark">
                        {d.donorName}
                        <span className="block text-[11px] text-stone-400 font-normal">{d.donorEmail}</span>
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-700 whitespace-nowrap">
                        {d.donorPhone || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs font-mono font-semibold text-stone-800 whitespace-nowrap">
                        {d.donorPan || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-700">{d.campaignTitle}</td>
                      <td className="px-4 py-3 font-bold text-emerald-700">
                        {formatCurrency(d.amount)}
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-400">
                        {formatDate(d.timestamp)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* CREATE CAMPAIGN MODAL */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-xl border border-stone-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-stone-100">
              <h3 className="text-base font-bold text-primary-dark">Create Fundraising Campaign</h3>
              <button
                onClick={() => {
                  if (uploadingImage) return;
                  setCreateModalOpen(false);
                  setCreateImageFile(null);
                  setCreateImagePreview('');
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
                  Campaign Title *
                </label>
                <input
                  {...createForm.register('title')}
                  className={inputClasses}
                  placeholder="e.g. Clean Drinking Water for Eruthukuttahalli"
                />
                {createForm.formState.errors.title && (
                  <p className="text-xs text-red-500 mt-1">
                    {createForm.formState.errors.title.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Cause Category *
                </label>
                <select {...createForm.register('category')} className={inputClasses}>
                  {programmeCategories.length === 0 ? (
                    <option value="">No programmes available</option>
                  ) : (
                    programmeCategories.map((progTitle) => (
                      <option key={progTitle} value={progTitle}>
                        {progTitle}
                      </option>
                    ))
                  )}
                </select>
                {createForm.formState.errors.category && (
                  <p className="text-xs text-red-500 mt-1">
                    {createForm.formState.errors.category.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  URL Slug (Optional, auto-generated if blank)
                </label>
                <input
                  {...createForm.register('slug')}
                  className={inputClasses}
                  placeholder="e.g. clean-drinking-water-eruthukuttahalli"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Fundraising Target (₹ INR) *
                  </label>
                  <input
                    type="number"
                    {...createForm.register('goalAmount', { valueAsNumber: true })}
                    className={inputClasses}
                    placeholder="250000"
                  />
                  {createForm.formState.errors.goalAmount && (
                    <p className="text-xs text-red-500 mt-1">
                      {createForm.formState.errors.goalAmount.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Raised Amount (₹ INR)
                  </label>
                  <input
                    type="number"
                    {...createForm.register('raisedAmount', { valueAsNumber: true })}
                    className={inputClasses}
                    placeholder="0"
                  />
                  {createForm.formState.errors.raisedAmount && (
                    <p className="text-xs text-red-500 mt-1">
                      {createForm.formState.errors.raisedAmount.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Publication Status
                  </label>
                  <select {...createForm.register('publicationStatus')} className={inputClasses}>
                    <option value="published">Published (Visible Publicly)</option>
                    <option value="draft">Draft (Admin Only)</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Campaign End Date
                  </label>
                  <input
                    type="date"
                    {...createForm.register('endDate')}
                    className={inputClasses}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Short Description (Card Summary) *
                </label>
                <textarea
                  {...createForm.register('description')}
                  rows={2}
                  className={inputClasses}
                  placeholder="Summary shown on campaign listings..."
                />
                {createForm.formState.errors.description && (
                  <p className="text-xs text-red-500 mt-1">
                    {createForm.formState.errors.description.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Full Project Description (Detail Page Narrative)
                </label>
                <textarea
                  {...createForm.register('fullDescription')}
                  rows={4}
                  className={inputClasses}
                  placeholder="In-depth project background, problem statement, community impact, and execution plan..."
                />
              </div>

              {/* Asset Presets */}
              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                  Select Local Asset or Cause Photo
                </label>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 mb-2">
                  {ASSET_PRESETS.map((asset) => (
                    <button
                      key={asset.name}
                      type="button"
                      onClick={() => {
                        setCreateImageFile(null);
                        setCreateImagePreview('');
                        createForm.setValue('imageUrl', asset.url, { shouldDirty: true, shouldValidate: true });
                      }}
                      className={`relative aspect-square rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                        createForm.watch('imageUrl') === asset.url
                          ? 'border-primary ring-2 ring-primary/30'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                      title={asset.name}
                    >
                      <img src={asset.url} alt={asset.name} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
                <div className="mb-3 flex items-center gap-3">
                  <div className="h-24 w-36 shrink-0 overflow-hidden rounded-lg border border-stone-200 bg-stone-100">
                    {(createImagePreview || createForm.watch('imageUrl')) && (
                      <img
                        src={createImagePreview || createForm.watch('imageUrl')}
                        alt="Campaign image preview"
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-stone-100 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-200">
                      <Upload size={14} />
                      {createImageFile ? 'Choose another image' : 'Upload image'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleCreateImageSelection}
                        disabled={uploadingImage}
                        className="sr-only"
                      />
                    </label>
                    {(createImagePreview || createForm.watch('imageUrl')) && (
                      <button
                        type="button"
                        onClick={clearCreateImage}
                        disabled={uploadingImage}
                        className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                      >
                        <X size={14} />
                        Remove image
                      </button>
                    )}
                  </div>
                </div>
                <p className="mb-2 text-xs text-stone-500">
                  Upload an image, choose a preset, or enter an image URL.
                  {createImageFile ? ` Selected: ${createImageFile.name}` : ''}
                </p>
                <input
                  {...createForm.register('imageUrl', {
                    onChange: () => {
                      setCreateImageFile(null);
                      setCreateImagePreview('');
                    },
                  })}
                  className={inputClasses}
                  placeholder="Asset URL (e.g. /images/logo-badge.jpeg or web URL)"
                  disabled={uploadingImage}
                />
              </div>

              <div className="pt-4 border-t border-stone-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (uploadingImage || createForm.formState.isSubmitting) return;
                    setCreateModalOpen(false);
                    setCreateImageFile(null);
                    setCreateImagePreview('');
                  }}
                  disabled={uploadingImage || createForm.formState.isSubmitting}
                  className="px-4 py-2 text-xs font-semibold text-stone-600 bg-stone-100 hover:bg-stone-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadingImage || createForm.formState.isSubmitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-primary hover:bg-primary-dark rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                >
                  {(uploadingImage || createForm.formState.isSubmitting) && (
                    <Loader2 size={14} className="animate-spin" />
                  )}
                  <span>
                    {uploadingImage
                      ? createImageFile
                        ? 'Uploading & creating...'
                        : 'Creating...'
                      : createForm.formState.isSubmitting
                      ? 'Creating...'
                      : 'Launch Campaign'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT CAMPAIGN MODAL */}
      {editingCampaign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-xl border border-stone-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-stone-100">
              <h3 className="text-base font-bold text-primary-dark">Edit Campaign Configuration</h3>
              <button
                disabled={uploadingImage}
                onClick={() => setEditingCampaign(null)}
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
                  Campaign Title *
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
                  Cause Category *
                </label>
                <select {...editForm.register('category')} className={inputClasses}>
                  {editingCampaign?.category &&
                    !programmeCategories.includes(editingCampaign.category) && (
                      <option value={editingCampaign.category}>{editingCampaign.category}</option>
                    )}
                  {programmeCategories.map((progTitle) => (
                    <option key={progTitle} value={progTitle}>
                      {progTitle}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  URL Slug
                </label>
                <input {...editForm.register('slug')} className={inputClasses} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Fundraising Target (₹)
                  </label>
                  <input
                    type="number"
                    {...editForm.register('goalAmount', { valueAsNumber: true })}
                    className={inputClasses}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Raised Amount (₹)
                  </label>
                  <input
                    type="number"
                    {...editForm.register('raisedAmount', { valueAsNumber: true })}
                    className={inputClasses}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Publication
                  </label>
                  <select {...editForm.register('publicationStatus')} className={inputClasses}>
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                    <option value="completed">Completed</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    Start Date
                  </label>
                  <input type="date" {...editForm.register('startDate')} className={inputClasses} />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                    End Date
                  </label>
                  <input type="date" {...editForm.register('endDate')} className={inputClasses} />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Short Summary *
                </label>
                <textarea {...editForm.register('description')} rows={2} className={inputClasses} />
                {editForm.formState.errors.description && (
                  <p className="text-xs text-red-500 mt-1">
                    {editForm.formState.errors.description.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1">
                  Full Description (Detail Page)
                </label>
                <textarea {...editForm.register('fullDescription')} rows={4} className={inputClasses} />
              </div>

              {/* Campaign image */}
              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                  Campaign Image
                </label>
                <div className="mb-3 flex items-center gap-3">
                  <div className="h-24 w-36 shrink-0 overflow-hidden rounded-lg border border-stone-200 bg-stone-100">
                    {(editImagePreview || editForm.watch('imageUrl')) && (
                      <img
                        src={editImagePreview || editForm.watch('imageUrl')}
                        alt="Campaign image preview"
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-stone-100 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-200">
                      <Upload size={14} />
                      {editImageFile ? 'Choose another image' : 'Upload image'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleEditImageSelection}
                        disabled={uploadingImage}
                        className="sr-only"
                      />
                    </label>
                    {(editImagePreview || editForm.watch('imageUrl')) && (
                      <button
                        type="button"
                        onClick={clearEditImage}
                        disabled={uploadingImage}
                        className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                      >
                        <X size={14} />
                        Remove image
                      </button>
                    )}
                  </div>
                </div>
                <p className="mb-2 text-xs text-stone-500">
                  Choose an image from this device or select a local preset below.
                  {editImageFile ? ` Selected: ${editImageFile.name}` : ''}
                </p>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {ASSET_PRESETS.map((asset) => (
                    <button
                      key={asset.name}
                      type="button"
                      disabled={uploadingImage}
                      onClick={() => {
                        setEditImageFile(null);
                        setEditImagePreview('');
                        editForm.setValue('imageUrl', asset.url, { shouldDirty: true, shouldValidate: true });
                      }}
                      className={`relative aspect-square rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                        !editImageFile && editForm.watch('imageUrl') === asset.url
                          ? 'border-primary ring-2 ring-primary/30'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                      title={asset.name}
                    >
                      <img src={asset.url} alt={asset.name} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-stone-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingCampaign(null)}
                  disabled={uploadingImage || editForm.formState.isSubmitting}
                  className="px-4 py-2 text-xs font-semibold text-stone-600 bg-stone-100 hover:bg-stone-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadingImage || editForm.formState.isSubmitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-primary hover:bg-primary-dark rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                >
                  {(uploadingImage || editForm.formState.isSubmitting) && (
                    <Loader2 size={14} className="animate-spin" />
                  )}
                  <span>
                    {uploadingImage
                      ? editImageFile
                        ? 'Uploading & saving...'
                        : 'Saving...'
                      : editForm.formState.isSubmitting
                      ? 'Saving...'
                      : 'Save Campaign'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIRM DELETE MODAL */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Campaign"
        message={`Are you sure you want to delete campaign "${deleteTarget?.title}"? All pledge associations will also be removed.`}
        confirmText="Delete Campaign"
        isLoading={isDeleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => !isDeleting && setDeleteTarget(null)}
      />
    </div>
  );
}
