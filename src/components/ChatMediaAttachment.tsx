import React, { memo, useEffect, useRef, useState } from 'react';
import {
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

const ChatMediaAttachmentInner: React.FC<ChatMediaAttachmentProps> = ({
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
  const [isImageDecoded, setIsImageDecoded] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(
    Boolean((msg.mediaId || msg.mediaUrl) && !getCachedMediaSync(msg.mediaId) && !isValidImageSrc(msg.mediaUrl))
  );
  const [isPreparingPreview, setIsPreparingPreview] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [pdfPreviewBlobUrl, setPdfPreviewBlobUrl] = useState<string | null>(null);
  const [textPreviewContent, setTextPreviewContent] = useState<string | null>(null);

  const recoveryAttemptedRef = useRef<boolean>(false);
  const recoveredObjectUrlRef = useRef<string | null>(null);
  const onMediaLoadedRef = useRef<(() => void) | undefined>(onMediaLoaded);
  const notifiedKeyRef = useRef<string>('');

  useEffect(() => {
    onMediaLoadedRef.current = onMediaLoaded;
  }, [onMediaLoaded]);

  const notifyMediaLoadedOnce = (attachmentKey: string) => {
    if (!attachmentKey || notifiedKeyRef.current === attachmentKey) return;
    notifiedKeyRef.current = attachmentKey;
    onMediaLoadedRef.current?.();
  };

  // Reset recovery state whenever message attachment changes
  useEffect(() => {
    recoveryAttemptedRef.current = false;
    notifiedKeyRef.current = '';
    setImageBroken(false);
    setIsRecovering(false);
    setIsImageDecoded(false);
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
    const attachmentKey = `${msg.id}_${msg.mediaId || ''}`;
    if (!msg.mediaId && !msg.mediaUrl) {
      setResolved(null);
      setIsLoading(false);
      return;
    }

    const syncItem = getCachedMediaSync(msg.mediaId);
    if (syncItem && !syncItem.isPreviewOnly && (syncItem.blob || syncItem.dataUrl)) {
      setResolved(syncItem);
      setIsLoading(false);
      notifyMediaLoadedOnce(attachmentKey);
      return;
    }

    if (syncItem || isValidImageSrc(msg.mediaUrl)) {
      if (syncItem) setResolved(syncItem);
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
        notifyMediaLoadedOnce(attachmentKey);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    msg.id,
    msg.mediaId,
    msg.mediaUrl,
    msg.mediaType,
    msg.mediaName,
    msg.mediaMimeType,
    msg.mediaSize,
    msg.createdAt,
    chatId,
  ]);

  // Create object URL ONLY when an inline preview/source is missing so thumbnails never flicker/swap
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
      (isValidImageSrc(resolved?.dataUrl) && resolved?.dataUrl) ||
      (isValidImageSrc(msg.mediaUrl) && msg.mediaUrl) ||
      '';

    if (inlineCandidate) {
      setDisplaySrc((prev) => (prev === inlineCandidate ? prev : inlineCandidate));
      setImageBroken(false);
      return;
    }

    if (!resolved) {
      return;
    }

    void createObjectUrlForMediaRecord(resolved, '').then((res) => {
      if (cancelled) {
        if (res?.isObjectUrl && res.url) {
          URL.revokeObjectURL(res.url);
        }
        return;
      }
      if (res?.isObjectUrl && res.url) {
        createdObjectUrl = res.url;
      }
      const nextUrl = res?.url || '';
      if (nextUrl) {
        setDisplaySrc(nextUrl);
        setImageBroken(false);
      }
    });

    return () => {
      cancelled = true;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [resolved, msg.mediaType, msg.mediaUrl]);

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
  const isTextPreviewable =
    ['TXT', 'CSV', 'JSON', 'XML', 'MD'].includes(extBadge) ||
    effectiveMime.toLowerCase().startsWith('text/') ||
    effectiveMime.toLowerCase().includes('json');
  const hasViewableSource = Boolean(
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

  const handleOpenDocumentPreview = async () => {
    if (!hasViewableSource || isPreparingPreview) return;
    setIsPreparingPreview(true);
    try {
      const verifiedBlob = await fetchAndVerifyMediaBlob({
        mediaId: msg.mediaId,
        chatId,
        blob: resolved?.blob,
        dataUrl: resolved?.dataUrl || msg.mediaUrl,
        fileName: effectiveName,
        mimeType: isPdf ? 'application/pdf' : effectiveMime,
      });
      if (verifiedBlob) {
        if (resolved && !resolved.blob) {
          setResolved({ ...resolved, blob: verifiedBlob, isPreviewOnly: false });
        }
        if (isPdf) {
          setPdfPreviewBlobUrl(URL.createObjectURL(verifiedBlob));
        } else if (isTextPreviewable) {
          const text = await verifiedBlob.text();
          setTextPreviewContent(text);
        }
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
        className={`w-[220px] sm:w-[260px] h-[168px] sm:h-[196px] rounded-2xl border flex flex-col items-center justify-center gap-2 text-xs select-none ${
          isDefaultCaption ? '' : 'mb-2'
        } ${
          isMine
            ? 'bg-black/20 border-white/15 text-white/90'
            : isDark
            ? 'bg-white/[0.05] border-white/10 text-gray-300'
            : 'bg-gray-100 border-gray-200 text-gray-700'
        }`}
      >
        <Loader2 size={18} className="animate-spin text-indigo-300" />
        <span className="font-semibold text-[11px]">Loading photo...</span>
      </div>
    );
  }

  return (
    <div
      className={`select-none ${isDefaultCaption ? '' : 'mb-2'}`}
      onContextMenu={(e) => e.preventDefault()}
    >
      {effectiveType === 'image' && effectiveSrc && !imageBroken && (
        <div className="relative group w-[220px] sm:w-[260px] h-[168px] sm:h-[196px] overflow-hidden rounded-2xl border border-white/15 bg-black/25">
          {!isImageDecoded && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/20 pointer-events-none">
              <Loader2 size={16} className="animate-spin text-white/60" />
            </div>
          )}
          <img
            src={effectiveSrc}
            alt={effectiveName}
            loading="eager"
            decoding="async"
            referrerPolicy="no-referrer"
            draggable={false}
            onContextMenu={(e) => e.preventDefault()}
            onLoad={() => {
              setImageBroken(false);
              setIsImageDecoded(true);
              notifyMediaLoadedOnce(`${msg.id}_${msg.mediaId || ''}`);
            }}
            onError={() => {
              void handleRecoverMediaStream(false);
            }}
            onClick={() => setIsLightboxOpen(true)}
            className={`w-full h-full object-cover cursor-pointer transition-opacity duration-150 select-none ${
              isImageDecoded ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <button
            type="button"
            onClick={() => setIsLightboxOpen(true)}
            title="View full image"
            aria-label="View full image"
            className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-black/75 hover:bg-black/90 text-white flex items-center justify-center cursor-pointer"
          >
            <Maximize2 size={13} />
          </button>
        </div>
      )}

      {effectiveType === 'image' && (!effectiveSrc || imageBroken) && !isLoading && (
        <div
          className={`w-full min-w-[220px] rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2.5 border ${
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
          </div>
        </div>
      )}

      {effectiveType === 'file' && (
        <div
          className={`w-full min-w-[210px] rounded-2xl px-3 py-2 flex items-center justify-between gap-2.5 border transition-colors ${
            isMine
              ? 'bg-black/25 border-white/15 text-white'
              : isDark
              ? 'bg-white/[0.06] border-white/10 text-gray-100'
              : 'bg-gray-100 border-gray-200 text-gray-900'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 font-black text-[9px] tracking-wider ${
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

          {hasViewableSource && (isPdf || isTextPreviewable) && (
            <button
              type="button"
              onClick={() => void handleOpenDocumentPreview()}
              disabled={isPreparingPreview}
              title="View in app"
              className={`h-7 px-2.5 rounded-lg text-[10.5px] font-bold flex items-center gap-1 shrink-0 cursor-pointer transition-colors disabled:opacity-60 ${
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
        </div>
      )}

      {/* Fullscreen Image Lightbox (View-only, non-downloadable) */}
      {isLightboxOpen && effectiveType === 'image' && effectiveSrc && (
        <div
          onClick={() => setIsLightboxOpen(false)}
          onContextMenu={(e) => e.preventDefault()}
          className="fixed inset-0 z-[120] bg-black/90 backdrop-blur-xl flex flex-col items-center justify-center p-4 animate-in fade-in duration-150 select-none"
        >
          <div className="w-full max-w-4xl flex items-center justify-between gap-3 mb-3 px-2">
            <div className="min-w-0 text-white">
              <p className="text-xs font-bold truncate flex items-center gap-1.5">
                <ImageIcon size={14} className="text-indigo-400 shrink-0" />
                <span className="truncate">{effectiveName}</span>
              </p>
              {effectiveSize > 0 && (
                <p className="text-[10px] text-gray-300 tabular-nums">
                  {formatFileSize(effectiveSize)} · View Only
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsLightboxOpen(false)}
              aria-label="Close image preview"
              className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X size={17} />
            </button>
          </div>
          <img
            src={effectiveSrc}
            alt={effectiveName}
            referrerPolicy="no-referrer"
            draggable={false}
            onContextMenu={(e) => e.preventDefault()}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[80dvh] max-w-full rounded-2xl object-contain shadow-2xl select-none"
          />
        </div>
      )}

      {/* Fullscreen In-App PDF Viewer Modal (View-only, toolbar hidden) */}
      {pdfPreviewBlobUrl && (
        <div
          onClick={() => setPdfPreviewBlobUrl(null)}
          onContextMenu={(e) => e.preventDefault()}
          className="fixed inset-0 z-[120] bg-black/90 backdrop-blur-xl flex flex-col items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150 select-none"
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
                  PDF · {formatFileSize(effectiveSize)} · View Only
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setPdfPreviewBlobUrl(null)}
              aria-label="Close PDF preview"
              className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X size={17} />
            </button>
          </div>
          <iframe
            src={`${pdfPreviewBlobUrl}#toolbar=0&navpanes=0`}
            title={effectiveName}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl h-[78dvh] rounded-2xl bg-white border border-white/20 shadow-2xl"
          />
        </div>
      )}

      {/* Fullscreen In-App Text Document Viewer Modal (View-only) */}
      {textPreviewContent !== null && (
        <div
          onClick={() => setTextPreviewContent(null)}
          className="fixed inset-0 z-[120] bg-black/90 backdrop-blur-xl flex flex-col items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl flex items-center justify-between gap-3 mb-2.5 px-2"
          >
            <div className="min-w-0 text-white">
              <p className="text-xs font-bold truncate flex items-center gap-1.5">
                <FileText size={14} className="text-indigo-400 shrink-0" />
                <span className="truncate">{effectiveName}</span>
              </p>
              <p className="text-[10px] text-gray-300 tabular-nums">
                {extBadge} · View Only
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTextPreviewContent(null)}
              aria-label="Close document preview"
              className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X size={17} />
            </button>
          </div>
          <pre
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl h-[75dvh] overflow-auto rounded-2xl bg-[#0B1022] text-gray-100 p-4 text-xs font-mono whitespace-pre-wrap break-words border border-white/15 shadow-2xl select-none"
          >
            {textPreviewContent}
          </pre>
        </div>
      )}
    </div>
  );
};

export const ChatMediaAttachment = memo(
  ChatMediaAttachmentInner,
  (prev, next) =>
    prev.msg.id === next.msg.id &&
    prev.msg.mediaId === next.msg.mediaId &&
    prev.msg.mediaUrl === next.msg.mediaUrl &&
    prev.msg.mediaSize === next.msg.mediaSize &&
    prev.msg.text === next.msg.text &&
    prev.chatId === next.chatId &&
    prev.isMine === next.isMine &&
    prev.isDark === next.isDark
);
