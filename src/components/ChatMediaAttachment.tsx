import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  RotateCw,
  X,
} from 'lucide-react';
import { ChatMessage } from '../types';
import {
  createObjectUrlForMediaRecord,
  downloadChatMedia,
  fetchAndVerifyMediaBlob,
  formatFileSize,
  getCachedMediaSync,
  getFileExtensionBadge,
  isValidImageSrc,
  resolveMediaFromIndexedDB,
  StoredChatMedia,
} from '../utils/chatMediaStorage';

interface ChatMediaAttachmentProps {
  msg: ChatMessage;
  chatId: string;
  isMine: boolean;
  isDark: boolean;
  onMediaLoaded?: () => void;
}

export const ChatMediaAttachment: React.FC<ChatMediaAttachmentProps> = ({
  msg,
  chatId,
  isMine,
  isDark,
  onMediaLoaded,
}) => {
  const [resolved, setResolved] = useState<StoredChatMedia | null>(() =>
    getCachedMediaSync(msg.mediaId)
  );
  const [displaySrc, setDisplaySrc] = useState<string>(() => {
    const cached = getCachedMediaSync(msg.mediaId);
    const candidate = cached?.previewDataUrl || cached?.dataUrl || msg.mediaUrl || '';
    return isValidImageSrc(candidate) ? candidate : '';
  });
  const [recoveredSrc, setRecoveredSrc] = useState<string>('');
  const [imageBroken, setImageBroken] = useState<boolean>(false);
  const [isRecovering, setIsRecovering] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(
    Boolean((msg.mediaId || msg.mediaUrl) && !getCachedMediaSync(msg.mediaId))
  );
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadDone, setDownloadDone] = useState(false);
  const [isPreparingPreview, setIsPreparingPreview] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [pdfPreviewBlobUrl, setPdfPreviewBlobUrl] = useState<string | null>(null);

  const recoveryAttemptedRef = useRef<boolean>(false);
  const recoveredObjectUrlRef = useRef<string | null>(null);

  // Reset recovery state whenever message attachment changes
  useEffect(() => {
    recoveryAttemptedRef.current = false;
    setImageBroken(false);
    setIsRecovering(false);
    if (recoveredObjectUrlRef.current) {
      URL.revokeObjectURL(recoveredObjectUrlRef.current);
      recoveredObjectUrlRef.current = null;
    }
    setRecoveredSrc('');
  }, [msg.id, msg.mediaId, msg.mediaUrl]);

  useEffect(() => {
    return () => {
      if (recoveredObjectUrlRef.current) {
        URL.revokeObjectURL(recoveredObjectUrlRef.current);
        recoveredObjectUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!msg.mediaId && !msg.mediaUrl) {
      setResolved(null);
      setIsLoading(false);
      return;
    }

    const syncItem = getCachedMediaSync(msg.mediaId);
    if (syncItem && !syncItem.isPreviewOnly && (syncItem.blob || syncItem.dataUrl)) {
      setResolved(syncItem);
      setIsLoading(false);
      return;
    }

    if (syncItem) {
      setResolved(syncItem);
      setIsLoading(false);
    } else {
      setIsLoading(true);
    }

    resolveMediaFromIndexedDB({
      mediaId: msg.mediaId,
      chatId,
      mediaType: msg.mediaType,
      mediaName: msg.mediaName,
      mediaMimeType: msg.mediaMimeType,
      mediaSize: msg.mediaSize,
      mediaUrl: msg.mediaUrl,
      createdAt: msg.createdAt,
    }).then((item) => {
      if (!cancelled) {
        setResolved(item);
        setIsLoading(false);
        onMediaLoaded?.();
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    msg.mediaId,
    msg.mediaUrl,
    msg.mediaType,
    msg.mediaName,
    msg.mediaMimeType,
    msg.mediaSize,
    msg.createdAt,
    chatId,
    onMediaLoaded,
  ]);

  // Create validated object URL when Blob exists or when inline image needs decoding
  useEffect(() => {
    let cancelled = false;
    let createdObjectUrl: string | null = null;
    const rawType = resolved?.mediaType || msg.mediaType || 'image';
    const type = rawType === 'video' || rawType === 'audio' ? 'file' : rawType;

    if (type === 'file') {
      setDisplaySrc('');
      return;
    }

    const inlineCandidate =
      (isValidImageSrc(resolved?.previewDataUrl) && resolved?.previewDataUrl) ||
      (isValidImageSrc(msg.mediaUrl) && msg.mediaUrl) ||
      '';

    if (inlineCandidate && !resolved?.blob && !isLightboxOpen) {
      setDisplaySrc(inlineCandidate);
      setImageBroken(false);
      return;
    }

    void createObjectUrlForMediaRecord(resolved, inlineCandidate).then((res) => {
      if (cancelled) {
        if (res?.isObjectUrl && res.url) {
          URL.revokeObjectURL(res.url);
        }
        return;
      }
      if (res?.isObjectUrl && res.url) {
        createdObjectUrl = res.url;
      }
      const nextUrl = res?.url || inlineCandidate || '';
      setDisplaySrc(nextUrl);
      if (nextUrl) setImageBroken(false);
    });

    return () => {
      cancelled = true;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [resolved, msg.mediaType, msg.mediaUrl, isLightboxOpen]);

  useEffect(() => {
    return () => {
      if (pdfPreviewBlobUrl && pdfPreviewBlobUrl.startsWith('blob:')) {
        URL.revokeObjectURL(pdfPreviewBlobUrl);
      }
    };
  }, [pdfPreviewBlobUrl]);

  if (!msg.mediaId && !msg.mediaUrl) return null;

  const rawType = resolved?.mediaType || msg.mediaType || 'image';
  const effectiveType = rawType === 'video' || rawType === 'audio' ? 'file' : rawType;

  const validatedInline =
    (isValidImageSrc(resolved?.previewDataUrl) && resolved?.previewDataUrl) ||
    (isValidImageSrc(msg.mediaUrl) && msg.mediaUrl) ||
    '';

  const effectiveSrc =
    recoveredSrc ||
    (isValidImageSrc(displaySrc) ? displaySrc : '') ||
    validatedInline ||
    '';

  const effectiveName = resolved?.fileName || msg.mediaName || 'attachment';
  const effectiveMime =
    resolved?.mimeType || msg.mediaMimeType || 'application/octet-stream';
  const effectiveSize = resolved?.fileSize || msg.mediaSize || 0;
  const extBadge = getFileExtensionBadge(effectiveName, effectiveMime);
  const isPdf =
    extBadge === 'PDF' ||
    effectiveMime.toLowerCase().includes('pdf') ||
    effectiveName.toLowerCase().endsWith('.pdf');
  const hasDownloadableSource = Boolean(
    resolved?.blob ||
      resolved?.dataUrl ||
      msg.mediaId ||
      msg.mediaUrl
  );

  const isDefaultCaption =
    !msg.text ||
    msg.text === '📷 Photo' ||
    msg.text === '🎬 Video' ||
    msg.text === '🎵 Audio' ||
    msg.text === `📎 ${effectiveName}` ||
    msg.text.startsWith('📎 ');

  const handleTriggerDownload = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!hasDownloadableSource || isDownloading) return;
    setIsDownloading(true);
    setDownloadDone(false);
    try {
      await downloadChatMedia({
        mediaId: msg.mediaId,
        chatId,
        blob: resolved?.blob,
        dataUrl: resolved?.dataUrl || msg.mediaUrl,
        fileName: effectiveName,
        mimeType: isPdf ? 'application/pdf' : effectiveMime,
      });
      setDownloadDone(true);
      window.setTimeout(() => setDownloadDone(false), 2400);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleOpenPdfPreview = async () => {
    if (!hasDownloadableSource || isPreparingPreview) return;
    setIsPreparingPreview(true);
    try {
      const verifiedPdfBlob = await fetchAndVerifyMediaBlob({
        mediaId: msg.mediaId,
        chatId,
        blob: resolved?.blob,
        dataUrl: resolved?.dataUrl || msg.mediaUrl,
        fileName: effectiveName,
        mimeType: 'application/pdf',
      });
      if (verifiedPdfBlob) {
        if (resolved && !resolved.blob) {
          setResolved({ ...resolved, blob: verifiedPdfBlob, isPreviewOnly: false });
        }
        setPdfPreviewBlobUrl(URL.createObjectURL(verifiedPdfBlob));
      }
    } finally {
      setIsPreparingPreview(false);
    }
  };

  const handleRecoverMediaStream = async (forceManual = false) => {
    if (!forceManual && recoveryAttemptedRef.current) {
      setImageBroken(true);
      return;
    }
    recoveryAttemptedRef.current = true;
    setIsRecovering(true);
    try {
      const blob = await fetchAndVerifyMediaBlob({
        mediaId: msg.mediaId,
        chatId,
        blob: resolved?.blob,
        dataUrl: resolved?.dataUrl || msg.mediaUrl,
        fileName: effectiveName,
        mimeType: effectiveMime,
      });
      if (blob && blob.size > 0) {
        if (recoveredObjectUrlRef.current) {
          URL.revokeObjectURL(recoveredObjectUrlRef.current);
        }
        const objUrl = URL.createObjectURL(blob);
        recoveredObjectUrlRef.current = objUrl;
        setResolved((prev) =>
          prev
            ? { ...prev, blob, isPreviewOnly: false }
            : {
                mediaId: msg.mediaId || `rec_${msg.createdAt}`,
                chatId,
                mediaType: 'image',
                mimeType: blob.type || effectiveMime,
                fileName: effectiveName,
                fileSize: blob.size,
                blob,
                dataUrl: '',
                createdAt: msg.createdAt,
              }
        );
        setRecoveredSrc(objUrl);
        setDisplaySrc(objUrl);
        setImageBroken(false);
      } else {
        setImageBroken(true);
      }
    } catch {
      setImageBroken(true);
    } finally {
      setIsRecovering(false);
    }
  };

  if (isLoading && !effectiveSrc && effectiveType !== 'file') {
    return (
      <div
        className={`mb-1.5 rounded-full px-3 py-1.5 inline-flex items-center gap-2 text-xs ${
          isMine
            ? 'bg-black/20 text-white/90'
            : isDark
            ? 'bg-white/[0.05] text-gray-300'
            : 'bg-gray-100 text-gray-700'
        }`}
      >
        <Loader2 size={13} className="animate-spin shrink-0 text-indigo-300" />
        <span className="truncate font-semibold">Loading attachment...</span>
      </div>
    );
  }

  return (
    <div className={isDefaultCaption ? '' : 'mb-2'}>
      {effectiveType === 'image' && effectiveSrc && !imageBroken && (
        <div className="relative group overflow-hidden rounded-2xl border border-white/15 bg-black/20">
          <img
            src={effectiveSrc}
            alt={effectiveName}
            loading="lazy"
            decoding="async"
            onLoad={() => {
              setImageBroken(false);
              onMediaLoaded?.();
            }}
            onError={() => {
              void handleRecoverMediaStream(false);
            }}
            onClick={() => setIsLightboxOpen(true)}
            className="max-h-[240px] min-h-[72px] w-full object-cover cursor-pointer bg-black/15"
          />
          <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsLightboxOpen(true)}
              title="View full image"
              className="w-7 h-7 rounded-full bg-black/75 hover:bg-black/90 text-white flex items-center justify-center cursor-pointer"
            >
              <Maximize2 size={12} />
            </button>
            <button
              type="button"
              onClick={(e) => void handleTriggerDownload(e)}
              disabled={isDownloading}
              title="Download image"
              className="w-7 h-7 rounded-full bg-black/75 hover:bg-black/90 text-white flex items-center justify-center cursor-pointer disabled:opacity-60"
            >
              {isDownloading ? (
                <Loader2 size={12} className="animate-spin" />
              ) : downloadDone ? (
                <Check size={12} className="text-emerald-400" />
              ) : (
                <Download size={12} />
              )}
            </button>
          </div>
        </div>
      )}

      {effectiveType === 'image' && (!effectiveSrc || imageBroken) && !isLoading && (
        <div
          className={`w-full rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2.5 border ${
            isMine
              ? 'bg-black/25 border-white/15 text-white'
              : isDark
              ? 'bg-white/[0.06] border-white/10 text-gray-100'
              : 'bg-gray-100 border-gray-200 text-gray-900'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 flex items-center justify-center shrink-0">
              {isRecovering ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <ImageIcon size={14} />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold truncate leading-tight">{effectiveName}</p>
              <p className="text-[10px] opacity-75 truncate mt-0.5 tabular-nums">
                {isRecovering
                  ? 'Loading image...'
                  : effectiveSize > 0
                  ? `Image · ${formatFileSize(effectiveSize)}`
                  : 'Tap Retry to reload image'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void handleRecoverMediaStream(true)}
              disabled={isRecovering}
              className={`h-7 px-2.5 rounded-full text-[10.5px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60 ${
                isMine
                  ? 'bg-white/15 hover:bg-white/25 text-white'
                  : isDark
                  ? 'bg-white/10 hover:bg-white/20 text-indigo-300'
                  : 'bg-white hover:bg-gray-200 text-indigo-700 border border-gray-200'
              }`}
            >
              <RotateCw size={11} className={isRecovering ? 'animate-spin' : ''} />
              <span>Retry</span>
            </button>
            {hasDownloadableSource && (
              <button
                type="button"
                onClick={(e) => void handleTriggerDownload(e)}
                disabled={isDownloading}
                className={`h-7 px-2.5 rounded-full text-[10.5px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60 ${
                  downloadDone
                    ? 'bg-emerald-500/25 text-emerald-300'
                    : isMine
                    ? 'bg-white/20 hover:bg-white/30 text-white'
                    : 'bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-400'
                }`}
              >
                {isDownloading ? <Loader2 size={11} className="animate-spin" /> : <Download size={11} />}
                <span>Save</span>
              </button>
            )}
          </div>
        </div>
      )}

      {effectiveType === 'file' && (
        <div
          className={`w-full rounded-full px-3 py-2 flex items-center justify-between gap-2.5 border transition-colors ${
            isMine
              ? 'bg-black/25 border-white/15 text-white'
              : isDark
              ? 'bg-white/[0.06] border-white/10 text-gray-100'
              : 'bg-gray-100 border-gray-200 text-gray-900'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 font-black text-[9px] tracking-wider ${
                isPdf
                  ? 'bg-rose-500/25 text-rose-300 border border-rose-400/35'
                  : isMine
                  ? 'bg-white/20 text-white'
                  : 'bg-indigo-500/20 text-indigo-400 border border-indigo-400/30'
              }`}
            >
              <span>{extBadge}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold truncate leading-tight">{effectiveName}</p>
              <p className="text-[10px] opacity-75 truncate leading-tight mt-0.5 tabular-nums">
                {isLoading
                  ? 'Loading...'
                  : effectiveSize > 0
                  ? `${extBadge} · ${formatFileSize(effectiveSize)}`
                  : extBadge}
              </p>
            </div>
          </div>

          {hasDownloadableSource && (
            <div className="flex items-center gap-1 shrink-0">
              {isPdf && (
                <button
                  type="button"
                  onClick={() => void handleOpenPdfPreview()}
                  disabled={isPreparingPreview}
                  title="Preview PDF"
                  className={`h-7 px-2.5 rounded-full text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-60 ${
                    isMine
                      ? 'bg-white/15 hover:bg-white/25 text-white'
                      : isDark
                      ? 'bg-white/10 hover:bg-white/20 text-indigo-300'
                      : 'bg-white hover:bg-gray-200 text-indigo-700 border border-gray-200'
                  }`}
                >
                  {isPreparingPreview ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <Eye size={12} />
                  )}
                  <span>{isPreparingPreview ? 'Opening' : 'View'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={(e) => void handleTriggerDownload(e)}
                disabled={isDownloading}
                title="Download file"
                className={`h-7 px-2.5 rounded-full text-[10.5px] font-bold flex items-center gap-1 shrink-0 cursor-pointer transition-colors disabled:opacity-60 ${
                  downloadDone
                    ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40'
                    : isMine
                    ? 'bg-white/20 hover:bg-white/30 text-white'
                    : 'bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-400'
                }`}
              >
                {isDownloading ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : downloadDone ? (
                  <Check size={12} className="text-emerald-300" />
                ) : (
                  <Download size={12} />
                )}
                <span>
                  {isDownloading ? 'Saving' : downloadDone ? 'Saved' : 'Save'}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Fullscreen Image Lightbox */}
      {isLightboxOpen && effectiveType === 'image' && effectiveSrc && (
        <div
          onClick={() => setIsLightboxOpen(false)}
          className="fixed inset-0 z-[120] bg-black/90 backdrop-blur-xl flex flex-col items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div className="w-full max-w-4xl flex items-center justify-between gap-3 mb-3 px-2">
            <div className="min-w-0 text-white">
              <p className="text-xs font-bold truncate flex items-center gap-1.5">
                <ImageIcon size={14} className="text-indigo-400 shrink-0" />
                <span className="truncate">{effectiveName}</span>
              </p>
              {effectiveSize > 0 && (
                <p className="text-[10px] text-gray-300 tabular-nums">
                  {formatFileSize(effectiveSize)}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={(e) => void handleTriggerDownload(e)}
                disabled={isDownloading}
                className="min-h-[36px] px-3 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {isDownloading ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                <span>{isDownloading ? 'Preparing...' : 'Download'}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsLightboxOpen(false)}
                className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <X size={17} />
              </button>
            </div>
          </div>
          <img
            src={effectiveSrc}
            alt={effectiveName}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[80dvh] max-w-full rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}

      {/* Fullscreen In-App PDF Viewer Modal */}
      {pdfPreviewBlobUrl && (
        <div
          onClick={() => setPdfPreviewBlobUrl(null)}
          className="fixed inset-0 z-[120] bg-black/90 backdrop-blur-xl flex flex-col items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl flex items-center justify-between gap-3 mb-2.5 px-2"
          >
            <div className="min-w-0 text-white">
              <p className="text-xs font-bold truncate flex items-center gap-1.5">
                <FileText size={14} className="text-rose-400 shrink-0" />
                <span className="truncate">{effectiveName}</span>
              </p>
              {effectiveSize > 0 && (
                <p className="text-[10px] text-gray-300 tabular-nums">
                  PDF · {formatFileSize(effectiveSize)}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={(e) => void handleTriggerDownload(e)}
                disabled={isDownloading}
                className="min-h-[36px] px-3 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {isDownloading ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                <span>{isDownloading ? 'Preparing...' : 'Download'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPdfPreviewBlobUrl(null)}
                className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <X size={17} />
              </button>
            </div>
          </div>
          <iframe
            src={pdfPreviewBlobUrl}
            title={effectiveName}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl h-[78dvh] rounded-2xl bg-white border border-white/20 shadow-2xl"
          />
        </div>
      )}
    </div>
  );
};
