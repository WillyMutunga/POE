import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, ExternalLink, Download, FileText, ZoomIn, ZoomOut, AlertCircle, ChevronLeft, ChevronRight } from 'lucide-react';

const getAbsoluteUrl = (fileUrl) => {
  if (!fileUrl) return '';
  if (fileUrl.startsWith('http://') || fileUrl.startsWith('https://')) {
    return fileUrl;
  }
  const apiBase = import.meta.env.VITE_API_URL || 'https://poe.headwaycollege.ac.ke/api';
  const host = apiBase.replace(/\/api\/?$/, '');
  const cleanPath = fileUrl.startsWith('/') ? fileUrl : `/${fileUrl}`;
  return `${host}${cleanPath}`;
};

const getEmbedVideoUrl = (rawUrl) => {
  if (!rawUrl || !(rawUrl.startsWith('http://') || rawUrl.startsWith('https://'))) return null;

  // YouTube (watch?v=, youtu.be/, shorts/, embed/)
  const ytMatch = rawUrl.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,})/);
  if (ytMatch) {
    return `https://www.youtube.com/embed/${ytMatch[1]}?rel=0`;
  }

  // Google Drive (/file/d/ID/ or ?id=ID)
  const gdMatch = rawUrl.match(/drive\.google\.com\/(?:file\/d\/|open\?id=)([a-zA-Z0-9_-]+)/);
  if (gdMatch) {
    return `https://drive.google.com/file/d/${gdMatch[1]}/preview`;
  }

  // Vimeo (vimeo.com/ID)
  const vmMatch = rawUrl.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vmMatch) {
    return `https://player.vimeo.com/video/${vmMatch[1]}`;
  }

  return null;
};

const FileViewer = ({ url, onClose, title, items = [], initialIndex = 0 }) => {
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [mediaError, setMediaError] = useState(false);

  const hasList = Array.isArray(items) && items.length > 0;
  const safeIndex = hasList ? Math.max(0, Math.min(activeIndex, items.length - 1)) : 0;
  const activeItem = hasList ? items[safeIndex] : null;
  const activeUrl = activeItem ? (activeItem.file || activeItem.url || url) : url;
  const activeTitle = activeItem ? (activeItem.description || activeItem.title || title) : title;

  useEffect(() => {
    setActiveIndex(initialIndex || 0);
  }, [initialIndex, url]);

  useEffect(() => {
    setMediaError(false);
    setZoom(1);
    setPosition({ x: 0, y: 0 });
  }, [activeUrl]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      } else if (e.key === 'ArrowLeft' && hasList && safeIndex > 0) {
        e.preventDefault();
        setActiveIndex(safeIndex - 1);
      } else if (e.key === 'ArrowRight' && hasList && safeIndex < items.length - 1) {
        e.preventDefault();
        setActiveIndex(safeIndex + 1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasList, safeIndex, items.length, onClose]);

  if (!activeUrl) return null;

  const handleZoomIn = () => setZoom(prev => Math.min(prev + 0.25, 3));
  const handleZoomOut = () => {
    setZoom(prev => {
      const next = Math.max(prev - 0.25, 0.5);
      if (next === 1) {
        setPosition({ x: 0, y: 0 });
      }
      return next;
    });
  };
  const handleResetZoom = () => {
    setZoom(1);
    setPosition({ x: 0, y: 0 });
  };

  const handleMouseDown = (e) => {
    if (zoom <= 1) return;
    e.preventDefault();
    setIsDragging(true);
    setDragStart({ x: e.clientX - position.x, y: e.clientY - position.y });
  };

  const handleMouseMove = (e) => {
    if (!isDragging) return;
    setPosition({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const cleanUrl = (activeUrl || '').split('?')[0].split('#')[0];
  const embedVideoUrl = getEmbedVideoUrl(activeUrl);
  const isImage = !embedVideoUrl && cleanUrl.match(/\.(jpeg|jpg|gif|png|webp|jfif|pjpeg|pjp|svg)$/i);
  const isPdf = !embedVideoUrl && cleanUrl.match(/\.pdf$/i);
  const isVideo = !embedVideoUrl && cleanUrl.match(/\.(mp4|webm|ogg|mov|m4v|mkv|3gp)$/i);
  const isAudio = !embedVideoUrl && cleanUrl.match(/\.(mp3|wav|m4a|aac)$/i);
  const isOffice = !embedVideoUrl && cleanUrl.match(/\.(docx?|xlsx?|pptx?)$/i);
  const isExternalLink = !embedVideoUrl && !isImage && !isPdf && !isVideo && !isAudio && !isOffice && /^https?:\/\//i.test(activeUrl);

  const absoluteUrl = getAbsoluteUrl(activeUrl);

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 md:p-5 animate-in fade-in duration-300">
      <div className="absolute inset-0 bg-slate-900/90 backdrop-blur-md" onClick={onClose}></div>
      
      <div className="relative w-full max-w-6xl h-[92vh] max-h-[92vh] bg-white rounded-[28px] md:rounded-[32px] shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-300 border border-white/20">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-white z-10 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600 shadow-inner shrink-0">
              <FileText size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="font-black text-slate-800 tracking-tight line-clamp-1 text-sm md:text-base">{activeTitle || 'Evidence Preview'}</h3>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 bg-green-500 rounded-full"></span>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  Live Document Preview {hasList && items.length > 1 ? `• ${safeIndex + 1} of ${items.length}` : ''}
                </p>
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-2 shrink-0">
            <a 
              href={absoluteUrl} 
              download
              className="p-2.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all"
              title="Download file"
            >
              <Download size={18} />
            </a>
            <a 
              href={absoluteUrl} 
              target="_blank" 
              rel="noopener noreferrer"
              className="p-2.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all"
              title="Open in new tab"
            >
              <ExternalLink size={18} />
            </a>
            <button 
              onClick={onClose}
              className="p-2.5 bg-slate-100 text-slate-400 hover:bg-red-50 hover:text-red-500 rounded-xl transition-all cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Content Container */}
        <div className="flex-1 min-h-0 bg-slate-900 overflow-hidden flex items-center justify-center relative">
          {/* Subtle grid pattern background */}
          <div className="absolute inset-0 opacity-10 pointer-events-none" style={{ backgroundImage: 'radial-gradient(#ffffff 1px, transparent 1px)', backgroundSize: '20px 20px' }}></div>

          {hasList && items.length > 1 && (
            <>
              <button
                type="button"
                disabled={safeIndex === 0}
                onClick={() => setActiveIndex(safeIndex - 1)}
                className="absolute left-3 md:left-5 top-1/2 -translate-y-1/2 z-30 p-3 rounded-2xl bg-slate-950/75 hover:bg-[#0000FE] text-white border border-white/15 shadow-xl backdrop-blur-md transition-all disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
                title="Previous Evidence (Left Arrow)"
              >
                <ChevronLeft size={22} />
              </button>
              <button
                type="button"
                disabled={safeIndex === items.length - 1}
                onClick={() => setActiveIndex(safeIndex + 1)}
                className="absolute right-3 md:right-5 top-1/2 -translate-y-1/2 z-30 p-3 rounded-2xl bg-slate-950/75 hover:bg-[#0000FE] text-white border border-white/15 shadow-xl backdrop-blur-md transition-all disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
                title="Next Evidence (Right Arrow)"
              >
                <ChevronRight size={22} />
              </button>
            </>
          )}
          
          {mediaError ? (
            <div className="text-center p-12 md:p-20 bg-white rounded-[40px] border border-slate-100 shadow-2xl max-w-md mx-4 z-10">
              <div className="w-24 h-24 bg-red-50 text-red-500 rounded-3xl flex items-center justify-center mx-auto mb-8 shadow-inner">
                <AlertCircle size={48} />
              </div>
              <h4 className="text-2xl font-black text-slate-800 mb-3 tracking-tight">Preview Unavailable</h4>
              <p className="text-slate-500 font-medium mb-8">Could not load this file inline. Try opening it in a new tab or downloading it directly.</p>
              <div className="flex flex-col gap-3">
                <a 
                  href={absoluteUrl} 
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center px-8 py-4 bg-[#0000FE] text-white font-black rounded-2xl shadow-xl shadow-blue-200 hover:bg-blue-700 transition-all gap-2"
                >
                  <ExternalLink size={18} />
                  Open in New Tab
                </a>
                <a 
                  href={absoluteUrl} 
                  download
                  className="w-full inline-flex items-center justify-center px-8 py-4 bg-slate-100 text-slate-700 font-black rounded-2xl hover:bg-slate-200 transition-all gap-2"
                >
                  <Download size={18} />
                  Download File
                </a>
              </div>
            </div>
          ) : isImage ? (
            <div className="w-full h-full min-h-0 flex items-center justify-center relative">
              <div 
                className="w-full h-full min-h-0 p-3 md:p-5 flex items-center justify-center overflow-hidden"
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
                style={{ cursor: zoom > 1 ? (isDragging ? 'grabbing' : 'grab') : 'default' }}
              >
                <img 
                  src={absoluteUrl} 
                  alt="Evidence" 
                  onError={() => setMediaError(true)}
                  className="max-w-full max-h-full w-auto h-auto object-contain rounded-xl shadow-2xl select-none pointer-events-none" 
                  style={{
                    transform: `translate(${position.x}px, ${position.y}px) scale(${zoom})`,
                    transition: isDragging ? 'none' : 'transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
                  }}
                />
              </div>

              {/* Floating Zoom Toolbar */}
              <div className="absolute bottom-6 left-1/2 -translate-x-1/2 bg-slate-950/80 backdrop-blur-md px-6 py-2.5 rounded-2xl flex items-center gap-4 text-white border border-white/10 shadow-2xl z-20">
                <button 
                  onClick={handleZoomOut} 
                  className="p-1.5 hover:text-blue-400 transition-colors"
                  title="Zoom Out"
                >
                  <ZoomOut size={18} />
                </button>
                <span className="font-mono text-xs font-black min-w-[3.5rem] text-center select-none">
                  {Math.round(zoom * 100)}%
                </span>
                <button 
                  onClick={handleZoomIn} 
                  className="p-1.5 hover:text-blue-400 transition-colors"
                  title="Zoom In"
                >
                  <ZoomIn size={18} />
                </button>
                <div className="w-[1px] h-4 bg-white/20"></div>
                <button 
                  onClick={handleResetZoom} 
                  className="text-[10px] font-black uppercase tracking-widest px-2 py-1 bg-white/10 hover:bg-white/20 rounded-lg transition-all"
                  title="Reset Zoom"
                >
                  Reset
                </button>
              </div>
            </div>
          ) : isPdf ? (
            <div className="w-full h-full p-2 md:p-6 flex flex-col items-center justify-center relative z-10">
              <iframe
                src={`${absoluteUrl}#toolbar=1&navpanes=0`}
                title={title || "PDF Document"}
                className="w-full h-full rounded-2xl border-0 shadow-2xl bg-white"
              />
            </div>
          ) : embedVideoUrl ? (
            <div className="w-full h-full min-h-0 p-2 md:p-5 flex flex-col items-center justify-center relative z-10 bg-black gap-3">
              <iframe
                key={embedVideoUrl}
                src={embedVideoUrl}
                title={activeTitle || 'Video Preview'}
                className="w-full flex-1 min-h-0 rounded-2xl border-0 shadow-2xl bg-black"
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                allowFullScreen
              />
              <div className="flex items-center justify-between w-full px-2 text-xs text-slate-400 shrink-0">
                <span>If the video owner disabled embedding, open it directly:</span>
                <a
                  href={absoluteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-[#0000FE] text-white font-bold rounded-lg transition-all"
                >
                  <ExternalLink size={14} />
                  Open Video Link
                </a>
              </div>
            </div>
          ) : isVideo ? (
            <div className="w-full h-full min-h-0 p-3 md:p-5 flex items-center justify-center bg-black relative z-10">
              <video 
                key={absoluteUrl}
                src={absoluteUrl} 
                controls 
                autoPlay 
                playsInline
                preload="metadata"
                onError={() => setMediaError(true)}
                className="max-w-full max-h-full w-auto h-auto rounded-xl shadow-2xl"
              >
                Your browser does not support the video tag.
              </video>
            </div>
          ) : isAudio ? (
            <div className="text-center p-12 md:p-20 bg-white rounded-[40px] border border-slate-100 shadow-2xl max-w-md mx-4 relative z-10">
              <div className="w-24 h-24 bg-blue-50 text-[#0000FE] rounded-3xl flex items-center justify-center mx-auto mb-8 shadow-inner">
                <FileText size={48} />
              </div>
              <h4 className="text-2xl font-black text-slate-800 mb-6 tracking-tight">Audio Evidence</h4>
              <audio src={absoluteUrl} controls onError={() => setMediaError(true)} className="w-full" />
            </div>
          ) : isOffice ? (
            <div className="w-full h-full p-2 md:p-6 flex flex-col items-center justify-center relative z-10">
              <iframe
                src={`https://docs.google.com/viewer?url=${encodeURIComponent(absoluteUrl)}&embedded=true`}
                title={activeTitle || "Office Document"}
                className="w-full h-full rounded-2xl border-0 shadow-2xl bg-white"
              />
            </div>
          ) : isExternalLink ? (
            <div className="w-full h-full min-h-0 p-2 md:p-5 flex flex-col items-center justify-center relative z-10">
              <iframe
                key={absoluteUrl}
                src={absoluteUrl}
                title={activeTitle || "External Video / Link"}
                className="w-full h-full rounded-2xl border-0 shadow-2xl bg-white"
                allowFullScreen
              />
            </div>
          ) : (
            <div className="text-center p-12 md:p-20 bg-white rounded-[40px] border border-slate-100 shadow-2xl max-w-md mx-4 relative z-10">
              <div className="w-24 h-24 bg-red-50 text-red-500 rounded-3xl flex items-center justify-center mx-auto mb-8 shadow-inner">
                <Download size={48} />
              </div>
              <h4 className="text-2xl font-black text-slate-800 mb-3 tracking-tight">Unsupported Preview</h4>
              <p className="text-slate-500 font-medium mb-10">This file type cannot be previewed in-browser. Please download it to view on your device.</p>
              <a 
                href={absoluteUrl} 
                download
                className="w-full inline-flex items-center justify-center px-10 py-5 bg-[#0000FE] text-white font-black rounded-2xl shadow-xl shadow-blue-200 hover:bg-[#0000FE] transition-all active:scale-95"
              >
                Download File
              </a>
            </div>
          )}
        </div>

        {/* Footer info */}
        <div className="py-2.5 px-4 bg-slate-50 border-t border-slate-100 text-center shrink-0">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">POE Management System • Secure Evidence Viewer</p>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default FileViewer;
