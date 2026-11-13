import React, { useEffect, useState } from 'react';
import {
  Database,
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  Maximize2,
  Music,
  X,
} from 'lucide-react';
import { ChatMessage } from '../types';
import {
  downloadChatMedia,
  formatFileSize,
  getCachedMediaSync,
  getFileExtensionBadge,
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
  const [isLoading, setIsLoading] = useState<boolean>(
    Boolean((msg.mediaId || msg.mediaUrl) && !getCachedMediaSync(msg.mediaId))
  );
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!msg.mediaId && !msg.mediaUrl) {
      setResolved(null);
      setIsLoading(false);
      return;
    }

    const syncItem = getCachedMediaSync(msg.mediaId);
    if (syncItem) {
      setResolved(syncItem);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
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

  if (!msg.mediaId && !msg.mediaUrl) return null;

  const effectiveType = resolved?.mediaType || msg.mediaType || 'image';
  const effectiveSrc = resolved?.dataUrl || msg.mediaUrl || '';
  const effectiveName = resolved?.fileName || msg.mediaName || 'attachment';
  const effectiveMime =
    resolved?.mimeType || msg.mediaMimeType || 'application/octet-stream';
  const effectiveSize = resolved?.fileSize || msg.mediaSize || 0;
  const extBadge = getFileExtensionBadge(effectiveName, effectiveMime);

  const isDefaultCaption =
    !msg.text ||
    msg.text === '📷 Photo' ||
    msg.text === '🎬 Video' ||
    msg.text === '🎵 Audio' ||
    msg.text === `📎 ${effectiveName}` ||
    msg.text.startsWith('📎 ');

  if (isLoading && !effectiveSrc && effectiveType !== 'file') {
    return (
      <div
        className={`mb-1.5 rounded-2xl p-3 flex items-center gap-2.5 text-xs ${
          isMine
            ? 'bg-black/20 text-white/90'
            : isDark
            ? 'bg-white/[0.05] text-gray-300'
            : 'bg-gray-100 text-gray-700'
        }`}
      >
        <Database size={14} className="animate-pulse shrink-0 text-indigo-300" />
        <span className="truncate font-semibold">Loading media from local storage...</span>
      </div>
    );
  }

  return (
    <div className={isDefaultCaption ? '' : 'mb-2'}>
      {effectiveType === 'image' && effectiveSrc && (
        <div className="relative group overflow-hidden rounded-2xl border border-white/15 bg-black/20">
          <img
            src={effectiveSrc}
            alt={effectiveName}
            onLoad={() => onMediaLoaded?.()}
            onClick={() => setIsLightboxOpen(true)}
            className="max-h-[260px] w-full object-cover cursor-pointer transition-transform duration-200 hover:scale-[1.01]"
          />
          <div className="absolute top-2 left-2 px-2 py-0.5 rounded-lg bg-black/65 backdrop-blur-md text-[10px] font-bold text-emerald-300 flex items-center gap-1 pointer-events-none">
            <Database size={10} />
            <span>IndexedDB</span>
          </div>
          <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsLightboxOpen(true)}
              title="View full image"
              className="w-7 h-7 rounded-lg bg-black/65 hover:bg-black/85 text-white flex items-center justify-center backdrop-blur-md cursor-pointer"
            >
              <Maximize2 size={13} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                downloadChatMedia(effectiveSrc, effectiveName, effectiveMime);
              }}
              title="Download image"
              className="w-7 h-7 rounded-lg bg-black/65 hover:bg-black/85 text-white flex items-center justify-center backdrop-blur-md cursor-pointer"
            >
              <Download size={13} />
            </button>
          </div>
        </div>
      )}

      {effectiveType === 'video' && effectiveSrc && (
        <div className="overflow-hidden rounded-2xl border border-white/15 bg-black/40 space-y-1.5 p-1.5">
          <video
            src={effectiveSrc}
            controls
            playsInline
            preload="metadata"
            onLoadedMetadata={() => onMediaLoaded?.()}
            className="max-h-[250px] w-full rounded-xl bg-black"
          />
          <div className="flex items-center justify-between gap-2 px-1.5 py-0.5 text-[11px]">
            <span className="truncate font-semibold flex items-center gap-1 opacity-90">
              <Film size={12} className="shrink-0" />
              <span className="truncate">{effectiveName}</span>
            </span>
            <button
              type="button"
              onClick={() => downloadChatMedia(effectiveSrc, effectiveName, effectiveMime)}
              className="inline-flex items-center gap-1 font-bold underline shrink-0 cursor-pointer"
            >
              <Download size={11} />
              <span>{effectiveSize > 0 ? formatFileSize(effectiveSize) : 'Save'}</span>
            </button>
          </div>
        </div>
      )}

      {effectiveType === 'audio' && effectiveSrc && (
        <div
          className={`rounded-2xl p-2.5 space-y-2 border ${
            isMine
              ? 'bg-black/20 border-white/15 text-white'
              : isDark
              ? 'bg-white/[0.05] border-white/10 text-gray-100'
              : 'bg-gray-100 border-gray-200 text-gray-900'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold truncate flex items-center gap-1.5">
              <Music size={14} className="shrink-0 text-indigo-300" />
              <span className="truncate">{effectiveName}</span>
            </span>
            <button
              type="button"
              onClick={() => downloadChatMedia(effectiveSrc, effectiveName, effectiveMime)}
              className="text-[10px] opacity-85 hover:opacity-100 shrink-0 tabular-nums inline-flex items-center gap-1 cursor-pointer"
            >
              <Download size={10} />
              <span>{effectiveSize > 0 ? formatFileSize(effectiveSize) : 'Audio'}</span>
            </button>
          </div>
          <audio src={effectiveSrc} controls className="w-full h-9" />
        </div>
      )}

      {(effectiveType === 'file' || (!effectiveSrc && !isLoading)) && (
        <button
          type="button"
          disabled={!effectiveSrc}
          onClick={() => {
            if (effectiveSrc) {
              downloadChatMedia(effectiveSrc, effectiveName, effectiveMime);
            }
          }}
          className={`w-full text-left rounded-2xl p-3 flex items-center justify-between gap-3 border transition-colors ${
            effectiveSrc ? 'cursor-pointer' : 'cursor-default opacity-85'
          } ${
            isMine
              ? 'bg-black/25 hover:bg-black/35 border-white/15 text-white'
              : isDark
              ? 'bg-white/[0.06] hover:bg-white/[0.11] border-white/10 text-gray-100'
              : 'bg-gray-100 hover:bg-gray-200 border-gray-200 text-gray-900'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex flex-col items-center justify-center shrink-0 font-black text-[9px] tracking-wider ${
                isMine
                  ? 'bg-white/20 text-white'
                  : 'bg-indigo-500/20 text-indigo-400 border border-indigo-400/30'
              }`}
            >
              <FileText size={14} />
              <span className="mt-0.5 leading-none">{extBadge}</span>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">{effectiveName}</p>
              <p className="text-[10.5px] opacity-80 flex items-center gap-1 mt-0.5">
                <Database size={10} />
                <span>
                  {isLoading
                    ? 'Syncing document...'
                    : `IndexedDB · ${
                        effectiveSize > 0 ? formatFileSize(effectiveSize) : extBadge
                      }`}
                </span>
              </p>
            </div>
          </div>
          {effectiveSrc && (
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                isMine ? 'bg-white/15 text-white' : 'bg-indigo-500/15 text-indigo-400'
              }`}
            >
              <Download size={15} />
            </div>
          )}
        </button>
      )}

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
              <p className="text-[10px] text-emerald-400 flex items-center gap-1">
                <Database size={10} />
                <span>
                  Stored in IndexedDB
                  {effectiveSize > 0 ? ` · ${formatFileSize(effectiveSize)}` : ''}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  downloadChatMedia(effectiveSrc, effectiveName, effectiveMime);
                }}
                className="min-h-[38px] px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download size={14} />
                <span>Download</span>
              </button>
              <button
                type="button"
                onClick={() => setIsLightboxOpen(false)}
                className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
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
    </div>
  );
};
