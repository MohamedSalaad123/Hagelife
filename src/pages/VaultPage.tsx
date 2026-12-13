import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  FolderLock,
  Grid2x2,
  IdCard,
  Image as ImageIcon,
  KeyRound,
  List,
  Lock,
  Paperclip,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest, downloadVaultFile, fetchVaultFileBlob } from '../lib/api.ts';
import type { VaultCategory, VaultItem } from '../types/index.ts';

interface VaultFileDraft {
  fileName: string;
  mimeType: string;
  dataBase64: string;
  size: number;
}

const ACCEPTED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'application/pdf',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jfif: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
  pdf: 'application/pdf',
  txt: 'text/plain',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

const VAULT_PICKER_DRAFT_KEY = 'hagelife_vault_picker_draft';

function resolveFileMimeType(file: File): string {
  const raw = (file.type || '').trim().toLowerCase();
  if (raw === 'image/jpg' || raw === 'image/pjpeg') return 'image/jpeg';
  if (raw === 'image/x-png') return 'image/png';
  if (raw && raw !== 'application/octet-stream') return raw;
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  return EXT_TO_MIME[ext] || raw || 'application/octet-stream';
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getExpiryStatus(expiryDate?: string): 'none' | 'expired' | 'soon' {
  if (!expiryDate) return 'none';
  const target = Date.parse(`${expiryDate}T23:59:59Z`);
  if (Number.isNaN(target)) return 'none';
  const diffDays = Math.ceil((target - Date.now()) / 86400000);
  if (diffDays < 0) return 'expired';
  if (diffDays <= 60) return 'soon';
  return 'none';
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

async function optimizeImageIfNeeded(file: File): Promise<VaultFileDraft> {
  const mime = resolveFileMimeType(file);
  const canCanvasCompress =
    (mime === 'image/jpeg' || mime === 'image/png' || mime === 'image/webp') &&
    file.size > 1.5 * 1024 * 1024;

  if (!canCanvasCompress) {
    const dataUrl = await fileToDataUrl(file);
    return {
      fileName: file.name,
      mimeType: mime,
      dataBase64: dataUrl,
      size: file.size,
    };
  }

  try {
    const objectUrl = URL.createObjectURL(file);
    let img: HTMLImageElement;
    try {
      img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image load failed'));
        el.src = objectUrl;
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }

    const maxDim = 2048;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(img, 0, 0, w, h);

    let outMime = mime === 'image/png' ? 'image/png' : 'image/jpeg';
    let dataUrl = canvas.toDataURL(outMime, 0.85);
    let base64Part = dataUrl.includes(',') ? dataUrl.slice(dataUrl.indexOf(',') + 1) : dataUrl;
    let approxBytes = Math.round((base64Part.length * 3) / 4);

    if (outMime === 'image/png' && approxBytes > 3.5 * 1024 * 1024) {
      outMime = 'image/jpeg';
      dataUrl = canvas.toDataURL(outMime, 0.88);
      base64Part = dataUrl.includes(',') ? dataUrl.slice(dataUrl.indexOf(',') + 1) : dataUrl;
      approxBytes = Math.round((base64Part.length * 3) / 4);
    }

    if (approxBytes <= file.size) {
      return {
        fileName: outMime === 'image/jpeg' ? file.name.replace(/\.[^.]+$/, '.jpg') : file.name,
        mimeType: outMime,
        dataBase64: dataUrl,
        size: approxBytes,
      };
    }
  } catch {
    // Fall back to original file if canvas optimization fails
  }

  const dataUrl = await fileToDataUrl(file);
  return {
    fileName: file.name,
    mimeType: mime,
    dataBase64: dataUrl,
    size: file.size,
  };
}

const VaultThumb: React.FC<{
  item: VaultItem;
  vaultToken: string;
  className?: string;
}> = ({ item, vaultToken, className = '' }) => {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const isImage = Boolean(item.hasFile && item.mimeType?.startsWith('image/'));

  useEffect(() => {
    if (!isImage || !vaultToken) {
      setThumbUrl(null);
      return;
    }
    let active = true;
    let createdUrl: string | null = null;
    fetchVaultFileBlob(item._id, vaultToken, true)
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setThumbUrl(createdUrl);
        setFailed(false);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [item._id, item.fileId, isImage, vaultToken]);

  if (isImage && thumbUrl && !failed) {
    return (
      <img
        src={thumbUrl}
        alt={item.title}
        referrerPolicy="no-referrer"
        className={`object-cover w-full h-full ${className}`}
      />
    );
  }

  const Icon =
    item.category === 'certificate'
      ? Award
      : item.category === 'id'
        ? IdCard
        : item.category === 'photo'
          ? ImageIcon
          : FileText;

  return (
    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#16A37A]/12 via-slate-100 to-[#D6A84B]/12 dark:from-[#16A37A]/15 dark:via-[#101827] dark:to-[#D6A84B]/15 text-[#16A37A]">
      <Icon className="h-7 w-7 opacity-80" />
    </div>
  );
};

export const VaultPage: React.FC = () => {
  const { user, language, t, refreshSession, beginFilePicker, endFilePicker } = useApp();
  const [initialPickerDraft] = useState<{
    vaultToken?: string;
    editorOpen?: boolean;
    editingItem?: VaultItem | null;
    formTitle?: string;
    formCategory?: VaultCategory;
    formDocNumber?: string;
    formIssuer?: string;
    formIssueDate?: string;
    formExpiryDate?: string;
    formNotes?: string;
    formFavorite?: boolean;
    removeExistingFile?: boolean;
    expiresAt?: number;
  } | null>(() => {
    try {
      const raw = sessionStorage.getItem(VAULT_PICKER_DRAFT_KEY);
      if (!raw) return null;
      sessionStorage.removeItem(VAULT_PICKER_DRAFT_KEY);
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.expiresAt !== 'number' || parsed.expiresAt <= Date.now()) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  });
  const [hasVaultPin, setHasVaultPin] = useState<boolean>(Boolean(user?.hasVaultPin));
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [vaultToken, setVaultToken] = useState<string | null>(() => initialPickerDraft?.vaultToken || null);

  // Setup / Unlock / Reset PIN states
  const [setupPin, setSetupPin] = useState('');
  const [setupConfirmPin, setSetupConfirmPin] = useState('');
  const [unlockPin, setUnlockPin] = useState('');
  const [showPinText, setShowPinText] = useState(false);
  const [forgotPinMode, setForgotPinMode] = useState(false);
  const [resetPassword, setResetPassword] = useState('');
  const [resetNewPin, setResetNewPin] = useState('');
  const [resetConfirmPin, setResetConfirmPin] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Vault Items & Filters
  const [items, setItems] = useState<VaultItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<'all' | VaultCategory>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Add / Edit Modal
  const [editorOpen, setEditorOpen] = useState(() => Boolean(initialPickerDraft?.editorOpen));
  const [editingItem, setEditingItem] = useState<VaultItem | null>(() => initialPickerDraft?.editingItem || null);
  const [formTitle, setFormTitle] = useState(() => initialPickerDraft?.formTitle || '');
  const [formCategory, setFormCategory] = useState<VaultCategory>(
    () => initialPickerDraft?.formCategory || 'certificate'
  );
  const [formDocNumber, setFormDocNumber] = useState(() => initialPickerDraft?.formDocNumber || '');
  const [formIssuer, setFormIssuer] = useState(() => initialPickerDraft?.formIssuer || '');
  const [formIssueDate, setFormIssueDate] = useState(() => initialPickerDraft?.formIssueDate || '');
  const [formExpiryDate, setFormExpiryDate] = useState(() => initialPickerDraft?.formExpiryDate || '');
  const [formNotes, setFormNotes] = useState(() => initialPickerDraft?.formNotes || '');
  const [formFavorite, setFormFavorite] = useState(() => Boolean(initialPickerDraft?.formFavorite));
  const [formFile, setFormFile] = useState<VaultFileDraft | null>(null);
  const [removeExistingFile, setRemoveExistingFile] = useState(
    () => Boolean(initialPickerDraft?.removeExistingFile)
  );
  const [optimizingFile, setOptimizingFile] = useState(false);
  const [savingItem, setSavingItem] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Detail Preview Modal
  const [previewItem, setPreviewItem] = useState<VaultItem | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [revealNumber, setRevealNumber] = useState(false);

  // Change PIN Modal (when unlocked)
  const [changePinOpen, setChangePinOpen] = useState(false);
  const [cpCurrentPin, setCpCurrentPin] = useState('');
  const [cpAccountPassword, setCpAccountPassword] = useState('');
  const [cpUsePassword, setCpUsePassword] = useState(false);
  const [cpNewPin, setCpNewPin] = useState('');
  const [cpConfirmPin, setCpConfirmPin] = useState('');

  // Confirm Delete
  const [deleteTarget, setDeleteTarget] = useState<VaultItem | null>(null);

  useEffect(() => {
    let active = true;
    setCheckingStatus(true);
    apiRequest<{ hasVaultPin: boolean }>('/api/vault/status')
      .then((res) => {
        if (active) setHasVaultPin(res.hasVaultPin);
      })
      .catch(() => {
        if (active) setHasVaultPin(Boolean(user?.hasVaultPin));
      })
      .finally(() => {
        if (active) setCheckingStatus(false);
      });
    return () => {
      active = false;
    };
  }, [user?.hasVaultPin]);

  // Clear vault token cleanly when leaving /vault
  useEffect(() => {
    return () => {
      setVaultToken(null);
    };
  }, []);

  const showToast = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 3200);
  };

  const lockVault = useCallback(() => {
    try {
      sessionStorage.removeItem(VAULT_PICKER_DRAFT_KEY);
    } catch {
      // ignore
    }
    setVaultToken(null);
    setItems([]);
    setPreviewItem(null);
    setEditorOpen(false);
    setChangePinOpen(false);
    setUnlockPin('');
    setPinError(null);
  }, []);

  const loadVaultItems = useCallback(async () => {
    if (!vaultToken) return;
    setLoadingItems(true);
    setVaultError(null);
    try {
      const res = await apiRequest<{ items: VaultItem[] }>('/api/vault', {
        headers: { 'X-Vault-Token': vaultToken },
      });
      setItems(res.items);
    } catch (err) {
      const msg = (err as Error).message;
      if (msg.toLowerCase().includes('locked') || msg.toLowerCase().includes('expired')) {
        lockVault();
        setPinError(msg);
      } else {
        setVaultError(msg);
      }
    } finally {
      setLoadingItems(false);
    }
  }, [vaultToken, lockVault]);

  useEffect(() => {
    if (vaultToken) {
      loadVaultItems();
    }
  }, [vaultToken, loadVaultItems]);

  // Preview Blob URL loader
  useEffect(() => {
    if (!previewItem || !previewItem.hasFile || !vaultToken) {
      setPreviewUrl(null);
      return;
    }
    const canInline =
      Boolean(previewItem.mimeType?.startsWith('image/')) ||
      previewItem.mimeType === 'application/pdf';
    if (!canInline) {
      setPreviewUrl(null);
      return;
    }

    let active = true;
    let url: string | null = null;
    setPreviewLoading(true);
    fetchVaultFileBlob(previewItem._id, vaultToken, true)
      .then((blob) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setPreviewUrl(url);
      })
      .catch(() => {
        if (active) setPreviewUrl(null);
      })
      .finally(() => {
        if (active) setPreviewLoading(false);
      });

    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [previewItem, vaultToken]);

  const handleSetupPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    setPinBusy(true);
    try {
      const res = await apiRequest<{ ok: boolean; hasVaultPin: boolean; vaultToken: string }>(
        '/api/vault/pin/setup',
        {
          method: 'POST',
          body: JSON.stringify({
            pin: setupPin,
            confirmPin: setupConfirmPin,
            language,
          }),
        }
      );
      setHasVaultPin(true);
      setVaultToken(res.vaultToken);
      setSetupPin('');
      setSetupConfirmPin('');
      await refreshSession();
    } catch (err) {
      setPinError((err as Error).message);
    } finally {
      setPinBusy(false);
    }
  };

  const handleUnlockVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    setPinBusy(true);
    try {
      const res = await apiRequest<{ ok: boolean; vaultToken: string }>('/api/vault/pin/unlock', {
        method: 'POST',
        body: JSON.stringify({ pin: unlockPin, language }),
      });
      setVaultToken(res.vaultToken);
      setUnlockPin('');
    } catch (err) {
      setPinError((err as Error).message);
    } finally {
      setPinBusy(false);
    }
  };

  const handleForgotResetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    setPinBusy(true);
    try {
      const res = await apiRequest<{ ok: boolean; hasVaultPin: boolean; vaultToken: string }>(
        '/api/vault/pin',
        {
          method: 'PUT',
          body: JSON.stringify({
            currentPassword: resetPassword,
            newPin: resetNewPin,
            confirmPin: resetConfirmPin,
            language,
          }),
        }
      );
      setHasVaultPin(true);
      setVaultToken(res.vaultToken);
      setForgotPinMode(false);
      setResetPassword('');
      setResetNewPin('');
      setResetConfirmPin('');
      showToast(t.vault.pinUpdatedMsg);
    } catch (err) {
      setPinError((err as Error).message);
    } finally {
      setPinBusy(false);
    }
  };

  const handleChangeVaultPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    setPinBusy(true);
    try {
      const res = await apiRequest<{ ok: boolean; vaultToken: string }>('/api/vault/pin', {
        method: 'PUT',
        body: JSON.stringify({
          ...(cpUsePassword ? { currentPassword: cpAccountPassword } : { currentPin: cpCurrentPin }),
          newPin: cpNewPin,
          confirmPin: cpConfirmPin,
          language,
        }),
      });
      setVaultToken(res.vaultToken);
      setChangePinOpen(false);
      setCpCurrentPin('');
      setCpAccountPassword('');
      setCpNewPin('');
      setCpConfirmPin('');
      showToast(t.vault.pinUpdatedMsg);
    } catch (err) {
      setPinError((err as Error).message);
    } finally {
      setPinBusy(false);
    }
  };

  const openNewEditor = (presetCategory?: VaultCategory) => {
    setEditingItem(null);
    setFormTitle('');
    setFormCategory(presetCategory || (categoryFilter === 'all' ? 'certificate' : categoryFilter));
    setFormDocNumber('');
    setFormIssuer('');
    setFormIssueDate('');
    setFormExpiryDate('');
    setFormNotes('');
    setFormFavorite(false);
    setFormFile(null);
    setRemoveExistingFile(false);
    setVaultError(null);
    setEditorOpen(true);
  };

  const openEditEditor = (item: VaultItem) => {
    setEditingItem(item);
    setFormTitle(item.title);
    setFormCategory(item.category);
    setFormDocNumber(item.docNumber || '');
    setFormIssuer(item.issuer || '');
    setFormIssueDate(item.issueDate || '');
    setFormExpiryDate(item.expiryDate || '');
    setFormNotes(item.notes || '');
    setFormFavorite(Boolean(item.isFavorite));
    setFormFile(null);
    setRemoveExistingFile(false);
    setVaultError(null);
    setPreviewItem(null);
    setEditorOpen(true);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    try {
      const file = e.target.files?.[0];
      if (!file) return;
      setVaultError(null);

      const mime = resolveFileMimeType(file);
      if (!ACCEPTED_MIME_TYPES.has(mime)) {
        setVaultError(
          language === 'so'
            ? 'Nooca faylkan lama oggola. Soo geli sawir (JPG, PNG, WEBP) ama PDF / Word.'
            : 'Unsupported file type. Upload JPG, PNG, WEBP, PDF, TXT, or DOC/DOCX.'
        );
        return;
      }

      setOptimizingFile(true);
      const prepared = await optimizeImageIfNeeded(file);
      if (prepared.size > 8 * 1024 * 1024) {
        setVaultError(
          language === 'so'
            ? 'Faylku wuu ka weyn yahay 8 MB. Fadlan dooro mid ka yar.'
            : 'File exceeds the 8 MB limit. Please choose a smaller file.'
        );
        return;
      }
      setFormFile(prepared);
      setRemoveExistingFile(false);
    } catch (err) {
      setVaultError((err as Error).message);
    } finally {
      setOptimizingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      try {
        sessionStorage.removeItem(VAULT_PICKER_DRAFT_KEY);
      } catch {
        // ignore
      }
      endFilePicker();
    }
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vaultToken) return;
    setSavingItem(true);
    setVaultError(null);
    try {
      const payload: Record<string, unknown> = {
        title: formTitle.trim(),
        category: formCategory,
        docNumber: formDocNumber.trim(),
        issuer: formIssuer.trim(),
        issueDate: formIssueDate,
        expiryDate: formExpiryDate,
        notes: formNotes.trim(),
        isFavorite: formFavorite,
      };
      if (formFile) {
        payload.file = {
          fileName: formFile.fileName,
          mimeType: formFile.mimeType,
          dataBase64: formFile.dataBase64,
        };
      } else if (removeExistingFile) {
        payload.removeFile = true;
      }

      if (editingItem) {
        await apiRequest(`/api/vault/${editingItem._id}`, {
          method: 'PUT',
          headers: { 'X-Vault-Token': vaultToken },
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/vault', {
          method: 'POST',
          headers: { 'X-Vault-Token': vaultToken },
          body: JSON.stringify(payload),
        });
      }

      setEditorOpen(false);
      showToast(t.vault.savedSuccess);
      await loadVaultItems();
    } catch (err) {
      setVaultError((err as Error).message);
    } finally {
      setSavingItem(false);
    }
  };

  const handleToggleFavorite = async (item: VaultItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!vaultToken) return;
    try {
      await apiRequest(`/api/vault/${item._id}`, {
        method: 'PUT',
        headers: { 'X-Vault-Token': vaultToken },
        body: JSON.stringify({ isFavorite: !item.isFavorite }),
      });
      await loadVaultItems();
    } catch (err) {
      setVaultError((err as Error).message);
    }
  };

  const executeDelete = async () => {
    if (!deleteTarget || !vaultToken) return;
    try {
      await apiRequest(`/api/vault/${deleteTarget._id}`, {
        method: 'DELETE',
        headers: { 'X-Vault-Token': vaultToken },
      });
      if (previewItem?._id === deleteTarget._id) {
        setPreviewItem(null);
      }
      setDeleteTarget(null);
      await loadVaultItems();
    } catch (err) {
      setVaultError((err as Error).message);
    }
  };

  const handleCopyDocNumber = async (num: string) => {
    try {
      await navigator.clipboard.writeText(num);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const stats = useMemo(() => {
    let certsAndIds = 0;
    let photos = 0;
    let expiring = 0;
    for (const item of items) {
      if (item.category === 'certificate' || item.category === 'id') certsAndIds++;
      if (item.category === 'photo') photos++;
      const exp = getExpiryStatus(item.expiryDate);
      if (exp === 'soon' || exp === 'expired') expiring++;
    }
    return {
      total: items.length,
      certsAndIds,
      photos,
      expiring,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (favoritesOnly && !item.isFavorite) return false;
      if (q) {
        const hay = `${item.title} ${item.issuer || ''} ${item.docNumber || ''} ${item.notes || ''} ${item.fileName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, categoryFilter, favoritesOnly, searchQuery]);

  const getCategoryLabel = (cat: VaultCategory) => {
    switch (cat) {
      case 'certificate':
        return t.vault.categories.certificate;
      case 'id':
        return t.vault.categories.id;
      case 'photo':
        return t.vault.categories.photo;
      default:
        return t.vault.categories.document;
    }
  };

  if (checkingStatus) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-56 rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-64 rounded-2xl bg-white dark:bg-[#1B2638] border border-slate-200 dark:border-slate-800" />
      </div>
    );
  }

  // 1. Setup Dedicated Vault PIN Gate
  if (!hasVaultPin) {
    return (
      <div className="mx-auto max-w-md py-6 sm:py-12">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-6 sm:p-8 space-y-6">
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="h-14 w-14 rounded-2xl bg-[#16A37A]/12 text-[#16A37A] flex items-center justify-center">
              <FolderLock className="h-7 w-7" />
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#101827] dark:text-white text-balance">
              {t.vault.setupTitle}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t.vault.setupDesc}
            </p>
          </div>

          {pinError && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-600 dark:text-red-400">
              {pinError}
            </div>
          )}

          <form onSubmit={handleSetupPin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                {t.vault.pinLabel}
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  required
                  autoFocus
                  type={showPinText ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="\d{4,6}"
                  maxLength={6}
                  value={setupPin}
                  onChange={(e) => setSetupPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder={t.vault.pinPlaceholder}
                  className="w-full min-h-[46px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] pl-10 pr-11 text-center font-mono text-lg font-bold tracking-[0.35em] text-[#101827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
                />
                <button
                  type="button"
                  onClick={() => setShowPinText((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label="Toggle PIN visibility"
                >
                  {showPinText ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                {t.vault.confirmPinLabel}
              </label>
              <input
                required
                type={showPinText ? 'text' : 'password'}
                inputMode="numeric"
                pattern="\d{4,6}"
                maxLength={6}
                value={setupConfirmPin}
                onChange={(e) => setSetupConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder={t.vault.pinPlaceholder}
                className="w-full min-h-[46px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-4 text-center font-mono text-lg font-bold tracking-[0.35em] text-[#101827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
              />
            </div>

            <button
              type="submit"
              disabled={pinBusy || setupPin.length < 4 || setupConfirmPin.length < 4}
              className="w-full min-h-[46px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white transition-colors inline-flex items-center justify-center gap-2"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>{t.vault.setupBtn}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  // 2. Locked Vault PIN Gate
  if (!vaultToken) {
    return (
      <div className="mx-auto max-w-md py-6 sm:py-12">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-6 sm:p-8 space-y-6">
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="h-14 w-14 rounded-2xl bg-[#D6A84B]/12 text-[#D6A84B] flex items-center justify-center">
              <Lock className="h-7 w-7" />
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#101827] dark:text-white text-balance">
              {t.vault.lockedTitle}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {forgotPinMode ? t.vault.resetWithPasswordDesc : t.vault.lockedDesc}
            </p>
          </div>

          {pinError && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-600 dark:text-red-400">
              {pinError}
            </div>
          )}

          {!forgotPinMode ? (
            <form onSubmit={handleUnlockVault} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  {t.vault.pinLabel}
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    required
                    autoFocus
                    type={showPinText ? 'text' : 'password'}
                    inputMode="numeric"
                    pattern="\d{4,6}"
                    maxLength={6}
                    value={unlockPin}
                    onChange={(e) => setUnlockPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder={t.vault.pinPlaceholder}
                    className="w-full min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] pl-10 pr-11 text-center font-mono text-xl font-bold tracking-[0.4em] text-[#101827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPinText((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    aria-label="Toggle PIN visibility"
                  >
                    {showPinText ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={pinBusy || unlockPin.length < 4}
                className="w-full min-h-[46px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white transition-colors inline-flex items-center justify-center gap-2"
              >
                <Lock className="h-4 w-4" />
                <span>{pinBusy ? t.vault.unlockingBtn : t.vault.unlockBtn}</span>
              </button>

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setForgotPinMode(true);
                    setPinError(null);
                  }}
                  className="text-xs font-medium text-[#16A37A] hover:underline py-1 px-2"
                >
                  {t.vault.forgotPinLink}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleForgotResetPin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.vault.accountPasswordLabel}
                </label>
                <input
                  required
                  autoFocus
                  type="password"
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3.5 text-sm text-[#101827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {t.vault.newPinLabel}
                  </label>
                  <input
                    required
                    type="password"
                    inputMode="numeric"
                    pattern="\d{4,6}"
                    maxLength={6}
                    value={resetNewPin}
                    onChange={(e) => setResetNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-center font-mono text-base font-bold tracking-[0.3em]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {t.vault.confirmPinLabel}
                  </label>
                  <input
                    required
                    type="password"
                    inputMode="numeric"
                    pattern="\d{4,6}"
                    maxLength={6}
                    value={resetConfirmPin}
                    onChange={(e) => setResetConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-center font-mono text-base font-bold tracking-[0.3em]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={pinBusy || !resetPassword || resetNewPin.length < 4}
                className="w-full min-h-[46px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white transition-colors"
              >
                {t.vault.saveNewPinBtn}
              </button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setForgotPinMode(false);
                    setPinError(null);
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 py-1 px-2"
                >
                  {t.vault.backToPinUnlock}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  // 3. Unlocked Private Vault Workspace
  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#101827] dark:text-white text-balance">
            {t.vault.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.vault.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setPinError(null);
              setChangePinOpen(true);
            }}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <KeyRound className="h-3.5 w-3.5 text-[#D6A84B]" />
            <span>{t.vault.changePinBtn}</span>
          </button>

          <button
            type="button"
            onClick={lockVault}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Lock className="h-3.5 w-3.5 text-slate-500" />
            <span>{t.vault.lockNowBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => openNewEditor()}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#16A37A] hover:bg-[#138a67] px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>{t.vault.addItemBtn}</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-[#16A37A]/30 bg-[#16A37A]/10 px-4 py-3 text-sm font-medium text-[#16A37A]">
          {statusMsg}
        </div>
      )}
      {vaultError && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400">
          {vaultError}
        </div>
      )}

      {/* 4-column Summary Metric Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.vault.statsTotal}
          </div>
          <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[#101827] dark:text-white">
            {stats.total}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.vault.statsDocsAndCerts}
          </div>
          <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[#16A37A]">
            {stats.certsAndIds}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.vault.statsPhotos}
          </div>
          <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[#101827] dark:text-white">
            {stats.photos}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.vault.statsExpiring}
          </div>
          <div
            className={`mt-1 font-display text-2xl font-bold tabular-nums ${
              stats.expiring > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-[#101827] dark:text-white'
            }`}
          >
            {stats.expiring}
          </div>
        </div>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#1B2638] border border-slate-200 dark:border-slate-800 overflow-x-auto">
          {(
            [
              { key: 'all' as const, label: t.vault.categories.all },
              { key: 'certificate' as const, label: t.vault.categories.certificate },
              { key: 'id' as const, label: t.vault.categories.id },
              { key: 'photo' as const, label: t.vault.categories.photo },
              { key: 'document' as const, label: t.vault.categories.document },
            ]
          ).map((cat) => {
            const active = categoryFilter === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setCategoryFilter(cat.key)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white dark:bg-[#101827] text-[#16A37A] shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-[#101827] dark:hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.vault.searchPlaceholder}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] pl-9 pr-3 text-sm text-[#101827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
            />
          </div>

          <button
            type="button"
            onClick={() => setFavoritesOnly((v) => !v)}
            className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              favoritesOnly
                ? 'border-[#D6A84B] bg-[#D6A84B]/12 text-[#D6A84B]'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] text-slate-600 dark:text-slate-300'
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${favoritesOnly ? 'fill-current' : ''}`} />
            <span>{t.vault.favoritesOnly}</span>
          </button>

          <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg transition-colors ${
                viewMode === 'grid'
                  ? 'bg-[#16A37A]/12 text-[#16A37A]'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
              }`}
            >
              <Grid2x2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg transition-colors ${
                viewMode === 'list'
                  ? 'bg-[#16A37A]/12 text-[#16A37A]'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
              }`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Content Area */}
      {loadingItems ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-56 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638]"
            />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-8 sm:p-12 text-center space-y-4">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-[#16A37A]/10 text-[#16A37A] flex items-center justify-center">
            <FileCheck2 className="h-7 w-7" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="font-display text-lg font-semibold text-[#101827] dark:text-white">
              {t.vault.emptyTitle}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t.vault.emptyDesc}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => openNewEditor('certificate')}
              className="min-h-[40px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] px-4 py-2 text-xs font-semibold text-white inline-flex items-center gap-1.5"
            >
              <Award className="h-4 w-4" />
              <span>{t.vault.categories.certificate}</span>
            </button>
            <button
              type="button"
              onClick={() => openNewEditor('id')}
              className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-2 text-xs font-semibold text-[#101827] dark:text-white inline-flex items-center gap-1.5"
            >
              <IdCard className="h-4 w-4 text-[#16A37A]" />
              <span>{t.vault.categories.id}</span>
            </button>
            <button
              type="button"
              onClick={() => openNewEditor('photo')}
              className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-2 text-xs font-semibold text-[#101827] dark:text-white inline-flex items-center gap-1.5"
            >
              <ImageIcon className="h-4 w-4 text-[#D6A84B]" />
              <span>{t.vault.categories.photo}</span>
            </button>
          </div>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((item) => {
            const expiryState = getExpiryStatus(item.expiryDate);
            return (
              <div
                key={item._id}
                onClick={() => {
                  setRevealNumber(false);
                  setPreviewItem(item);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setRevealNumber(false);
                    setPreviewItem(item);
                  }
                }}
                className="group cursor-pointer rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] overflow-hidden hover:border-[#16A37A]/50 transition-colors flex flex-col"
              >
                {/* Thumbnail / Visual Header */}
                <div className="relative h-40 w-full overflow-hidden border-b border-slate-100 dark:border-slate-800">
                  <VaultThumb item={item} vaultToken={vaultToken} />
                  <button
                    type="button"
                    onClick={(e) => handleToggleFavorite(item, e)}
                    aria-label="Pin item"
                    className="absolute top-2.5 right-2.5 h-9 w-9 rounded-xl bg-black/45 hover:bg-black/65 backdrop-blur-sm text-white flex items-center justify-center transition-colors"
                  >
                    <Star
                      className={`h-4 w-4 ${
                        item.isFavorite ? 'fill-[#D6A84B] text-[#D6A84B]' : 'text-white/90'
                      }`}
                    />
                  </button>
                </div>

                {/* Body */}
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div className="space-y-1.5">
                    {/* Unboxed inline metadata */}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-[#16A37A]">{getCategoryLabel(item.category)}</span>
                      {item.issueDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{item.issueDate}</span>
                        </>
                      )}
                      {item.hasFile && item.fileSize ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatBytes(item.fileSize)}</span>
                        </>
                      ) : null}
                    </div>

                    <h3 className="font-display text-base font-semibold text-[#101827] dark:text-white line-clamp-1">
                      {item.title}
                    </h3>

                    {item.issuer && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                        {item.issuer}
                      </p>
                    )}

                    {expiryState !== 'none' && item.expiryDate && (
                      <p
                        className={`text-xs font-medium tabular-nums ${
                          expiryState === 'expired'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {expiryState === 'expired' ? t.vault.expiredTag : t.vault.expiringSoonTag} ·{' '}
                        {item.expiryDate}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                    <span className="text-xs font-medium text-[#16A37A] group-hover:underline">
                      {t.vault.viewDetails}
                    </span>

                    <div
                      className="flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {item.hasFile && (
                        <button
                          type="button"
                          onClick={() =>
                            downloadVaultFile(item._id, vaultToken, item.fileName || item.title)
                          }
                          aria-label={t.vault.downloadFile}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-[#16A37A] hover:bg-[#16A37A]/10 transition-colors"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditEditor(item)}
                        aria-label={t.common.edit}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-[#101827] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        aria-label={t.common.delete}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-red-500 hover:bg-red-500/10 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {filteredItems.map((item) => {
            const expiryState = getExpiryStatus(item.expiryDate);
            return (
              <div
                key={item._id}
                onClick={() => {
                  setRevealNumber(false);
                  setPreviewItem(item);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setRevealNumber(false);
                    setPreviewItem(item);
                  }
                }}
                className="flex items-center justify-between gap-3 p-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="h-12 w-12 rounded-xl overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700">
                    <VaultThumb item={item} vaultToken={vaultToken} />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-[#101827] dark:text-white truncate">
                        {item.title}
                      </span>
                      {item.isFavorite && (
                        <Star className="h-3.5 w-3.5 shrink-0 fill-[#D6A84B] text-[#D6A84B]" />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="text-[#16A37A] font-medium">
                        {getCategoryLabel(item.category)}
                      </span>
                      {item.issuer && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-[160px]">{item.issuer}</span>
                        </>
                      )}
                      {item.expiryDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`tabular-nums ${
                              expiryState === 'expired'
                                ? 'text-red-600 dark:text-red-400 font-medium'
                                : expiryState === 'soon'
                                  ? 'text-amber-600 dark:text-amber-400 font-medium'
                                  : ''
                            }`}
                          >
                            {t.vault.expiresOn} {item.expiryDate}
                          </span>
                        </>
                      )}
                      {item.hasFile && item.fileSize ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatBytes(item.fileSize)}</span>
                        </>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                  {item.hasFile && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadVaultFile(item._id, vaultToken, item.fileName || item.title)
                      }
                      aria-label={t.vault.downloadFile}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:text-[#16A37A] hover:bg-[#16A37A]/10"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditEditor(item)}
                    aria-label={t.common.edit}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:text-[#101827] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    aria-label={t.common.delete}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:text-red-500 hover:bg-red-500/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Item Modal */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-[#101827] dark:text-white">
                {editingItem ? t.vault.editItemTitle : t.vault.newItemTitle}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  {t.vault.categoryLabel}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { key: 'certificate' as const, label: t.vault.categories.certificate, icon: Award },
                      { key: 'id' as const, label: t.vault.categories.id, icon: IdCard },
                      { key: 'photo' as const, label: t.vault.categories.photo, icon: ImageIcon },
                      { key: 'document' as const, label: t.vault.categories.document, icon: FileText },
                    ]
                  ).map((cat) => {
                    const Icon = cat.icon;
                    const active = formCategory === cat.key;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => setFormCategory(cat.key)}
                        className={`min-h-[42px] rounded-xl border px-2.5 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                          active
                            ? 'border-[#16A37A] bg-[#16A37A]/12 text-[#16A37A]'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.vault.titleLabel}
                </label>
                <input
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder={t.vault.titlePlaceholder}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm text-[#101827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {t.vault.docNumberLabel}
                  </label>
                  <input
                    value={formDocNumber}
                    onChange={(e) => setFormDocNumber(e.target.value)}
                    placeholder={t.vault.docNumberPlaceholder}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono text-[#101827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {t.vault.issuerLabel}
                  </label>
                  <input
                    value={formIssuer}
                    onChange={(e) => setFormIssuer(e.target.value)}
                    placeholder={t.vault.issuerPlaceholder}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm text-[#101827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {t.vault.issueDateLabel}
                  </label>
                  <input
                    type="date"
                    value={formIssueDate}
                    onChange={(e) => setFormIssueDate(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm text-[#101827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {t.vault.expiryDateLabel}
                  </label>
                  <input
                    type="date"
                    value={formExpiryDate}
                    onChange={(e) => setFormExpiryDate(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm text-[#101827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.vault.fileLabel}
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp,image/gif,image/heic,image/heif,application/pdf,.jpg,.jpeg,.jfif,.png,.webp,.pdf,.doc,.docx,.txt"
                  onChange={handleFileChange}
                  className="sr-only"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      beginFilePicker();
                      try {
                        if (vaultToken) {
                          sessionStorage.setItem(
                            VAULT_PICKER_DRAFT_KEY,
                            JSON.stringify({
                              vaultToken,
                              editorOpen: true,
                              editingItem,
                              formTitle,
                              formCategory,
                              formDocNumber,
                              formIssuer,
                              formIssueDate,
                              formExpiryDate,
                              formNotes,
                              formFavorite,
                              removeExistingFile,
                              expiresAt: Date.now() + 10 * 60 * 1000,
                            })
                          );
                        }
                      } catch {
                        // ignore storage restrictions
                      }
                      fileInputRef.current?.click();
                    }}
                    disabled={optimizingFile}
                    className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-dashed border-[#16A37A]/60 bg-[#16A37A]/8 hover:bg-[#16A37A]/15 px-4 py-2 text-xs font-semibold text-[#16A37A] transition-colors"
                  >
                    <Upload className="h-4 w-4" />
                    <span>
                      {optimizingFile
                        ? t.vault.optimizingImage
                        : formFile || (editingItem?.hasFile && !removeExistingFile)
                          ? t.vault.replaceFileBtn
                          : t.vault.chooseFileBtn}
                    </span>
                  </button>

                  {formFile ? (
                    <div className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                      <Paperclip className="h-3.5 w-3.5 text-[#16A37A]" />
                      <span className="truncate max-w-[180px]">{formFile.fileName}</span>
                      <span className="tabular-nums text-slate-400">({formatBytes(formFile.size)})</span>
                      <button
                        type="button"
                        onClick={() => setFormFile(null)}
                        className="text-red-500 hover:underline font-medium"
                      >
                        {t.vault.removeFileBtn}
                      </button>
                    </div>
                  ) : editingItem?.hasFile && !removeExistingFile ? (
                    <div className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                      <Paperclip className="h-3.5 w-3.5 text-[#16A37A]" />
                      <span className="truncate max-w-[180px]">{editingItem.fileName}</span>
                      <button
                        type="button"
                        onClick={() => setRemoveExistingFile(true)}
                        className="text-red-500 hover:underline font-medium"
                      >
                        {t.vault.removeFileBtn}
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.vault.notesLabel}
                </label>
                <textarea
                  rows={3}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder={t.vault.notesPlaceholder}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] p-3 text-sm text-[#101827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formFavorite}
                  onChange={(e) => setFormFavorite(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-[#16A37A]"
                />
                <span>{t.vault.pinToTopLabel}</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={savingItem || optimizingFile || !formTitle.trim()}
                  className="min-h-[42px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] disabled:opacity-60 px-5 text-xs font-semibold text-white"
                >
                  {savingItem ? t.common.saving : t.common.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail & Secure Media Preview Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-[#16A37A]">
                    {getCategoryLabel(previewItem.category)}
                  </span>
                  {previewItem.issueDate && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {t.vault.issuedOn} {previewItem.issueDate}
                      </span>
                    </>
                  )}
                  {previewItem.expiryDate && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {t.vault.expiresOn} {previewItem.expiryDate}
                      </span>
                    </>
                  )}
                </div>
                <h2 className="font-display text-xl font-bold text-[#101827] dark:text-white break-words">
                  {previewItem.title}
                </h2>
                {previewItem.issuer && (
                  <p className="text-xs text-slate-600 dark:text-slate-400">{previewItem.issuer}</p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {previewItem.docNumber && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-4 py-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {t.vault.docNumberLabel}
                  </div>
                  <div className="font-mono text-sm font-semibold text-[#101827] dark:text-white truncate">
                    {revealNumber
                      ? previewItem.docNumber
                      : `${'•'.repeat(Math.max(4, Math.min(8, previewItem.docNumber.length - 3)))}${previewItem.docNumber.slice(-3)}`}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setRevealNumber((v) => !v)}
                    className="min-h-[36px] min-w-[36px] rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                    aria-label="Reveal number"
                  >
                    {revealNumber ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyDocNumber(previewItem.docNumber!)}
                    className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                  >
                    {copiedId ? <Check className="h-3.5 w-3.5 text-[#16A37A]" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedId ? t.vault.copiedNumber : t.vault.copyNumber}</span>
                  </button>
                </div>
              </div>
            )}

            {/* File / Photo Preview */}
            {previewItem.hasFile ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F5F7FA] dark:bg-[#101827] overflow-hidden">
                {previewLoading ? (
                  <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                    {t.common.loading}
                  </div>
                ) : previewUrl && previewItem.mimeType?.startsWith('image/') ? (
                  <img
                    src={previewUrl}
                    alt={previewItem.title}
                    referrerPolicy="no-referrer"
                    className="w-full max-h-[55vh] object-contain mx-auto"
                  />
                ) : previewUrl && previewItem.mimeType === 'application/pdf' ? (
                  <iframe
                    src={previewUrl}
                    title={previewItem.title}
                    className="w-full h-[55vh] border-0"
                  />
                ) : (
                  <div className="p-6 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <FileText className="h-8 w-8 text-[#16A37A] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#101827] dark:text-white truncate">
                          {previewItem.fileName}
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          {formatBytes(previewItem.fileSize)}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        downloadVaultFile(
                          previewItem._id,
                          vaultToken,
                          previewItem.fileName || previewItem.title
                        )
                      }
                      className="min-h-[40px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] px-4 text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Download className="h-4 w-4" />
                      <span>{t.vault.downloadFile}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                {t.vault.noFileAttached}
              </div>
            )}

            {previewItem.notes && (
              <div className="space-y-1">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t.vault.notesLabel}
                </div>
                <p className="text-sm text-[#101827] dark:text-slate-200 whitespace-pre-wrap">
                  {previewItem.notes}
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                {previewItem.hasFile && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadVaultFile(
                        previewItem._id,
                        vaultToken,
                        previewItem.fileName || previewItem.title
                      )
                    }
                    className="min-h-[40px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] px-4 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                  >
                    <Download className="h-4 w-4" />
                    <span>{t.vault.downloadFile}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openEditEditor(previewItem)}
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-xs font-semibold text-[#101827] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                >
                  <Edit3 className="h-4 w-4" />
                  <span>{t.common.edit}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setDeleteTarget(previewItem)}
                className="min-h-[40px] rounded-xl border border-red-500/30 bg-red-500/10 hover:bg-red-500/15 px-4 text-xs font-semibold text-red-600 dark:text-red-400 inline-flex items-center gap-1.5"
              >
                <Trash2 className="h-4 w-4" />
                <span>{t.common.delete}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Change Vault PIN Modal */}
      {changePinOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#101827] dark:text-white">
                {t.vault.changePinBtn}
              </h2>
              <button
                type="button"
                onClick={() => setChangePinOpen(false)}
                className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {pinError && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-400">
                {pinError}
              </div>
            )}

            <form onSubmit={handleChangeVaultPin} className="space-y-3.5">
              <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#101827]">
                <button
                  type="button"
                  onClick={() => setCpUsePassword(false)}
                  className={`flex-1 min-h-[34px] rounded-lg text-xs font-semibold transition-colors ${
                    !cpUsePassword
                      ? 'bg-white dark:bg-[#1B2638] text-[#16A37A]'
                      : 'text-slate-500'
                  }`}
                >
                  {t.vault.currentPinLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setCpUsePassword(true)}
                  className={`flex-1 min-h-[34px] rounded-lg text-xs font-semibold transition-colors ${
                    cpUsePassword
                      ? 'bg-white dark:bg-[#1B2638] text-[#16A37A]'
                      : 'text-slate-500'
                  }`}
                >
                  {t.vault.accountPasswordLabel}
                </button>
              </div>

              {!cpUsePassword ? (
                <input
                  required
                  type="password"
                  inputMode="numeric"
                  pattern="\d{4,6}"
                  maxLength={6}
                  placeholder={t.vault.currentPinLabel}
                  value={cpCurrentPin}
                  onChange={(e) => setCpCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-center font-mono text-base font-bold tracking-[0.3em]"
                />
              ) : (
                <input
                  required
                  type="password"
                  placeholder={t.vault.accountPasswordLabel}
                  value={cpAccountPassword}
                  onChange={(e) => setCpAccountPassword(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
                />
              )}

              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  type="password"
                  inputMode="numeric"
                  pattern="\d{4,6}"
                  maxLength={6}
                  placeholder={t.vault.newPinLabel}
                  value={cpNewPin}
                  onChange={(e) => setCpNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-center font-mono text-base font-bold tracking-[0.3em]"
                />
                <input
                  required
                  type="password"
                  inputMode="numeric"
                  pattern="\d{4,6}"
                  maxLength={6}
                  placeholder={t.vault.confirmPinLabel}
                  value={cpConfirmPin}
                  onChange={(e) => setCpConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-center font-mono text-base font-bold tracking-[0.3em]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setChangePinOpen(false)}
                  className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-xs font-semibold"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={pinBusy}
                  className="min-h-[40px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] disabled:opacity-60 px-4 text-xs font-semibold text-white"
                >
                  {t.vault.saveNewPinBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t.vault.deleteConfirmTitle}
        message={t.vault.deleteConfirmDesc}
        confirmLabel={t.common.delete}
        cancelLabel={t.common.cancel}
        onConfirm={executeDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
