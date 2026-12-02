import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../api';
import SEO from '../../components/SEO';
import { BookOpen, CheckCircle2, ChevronLeft, ChevronRight, Layers, X, FileDown } from 'lucide-react';

const StudentNotes = () => {
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeNote, setActiveNote] = useState(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [toggling, setToggling] = useState(false);

  useEffect(() => {
    fetchNotes();
  }, []);

  const fetchNotes = async () => {
    setLoading(true);
    try {
      const res = await api.get('/academic/notes/');
      setNotes(res.data || []);
    } catch (err) {
      console.error('Error loading notes:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenNote = async (noteId) => {
    try {
      const res = await api.get(`/academic/notes/${noteId}/`);
      const full = res.data;
      setActiveNote(full);
      const completed = new Set(full.completed_section_ids || []);
      const firstUnread = (full.sections || []).findIndex(s => !completed.has(s.id));
      setActiveIdx(firstUnread >= 0 ? firstUnread : 0);
    } catch (err) {
      alert('Failed to open study notes.');
    }
  };

  const handleToggleSection = async (sectionId, markComplete, advance = false) => {
    if (!activeNote) return;
    setToggling(true);
    try {
      const res = await api.post(`/academic/notes/${activeNote.id}/progress/`, {
        section_id: sectionId,
        completed: markComplete
      });
      setActiveNote(prev => ({
        ...prev,
        completed_section_ids: res.data.completed_section_ids,
        completed_sections: res.data.completed_sections,
        total_sections: res.data.total_sections,
        progress_percent: res.data.progress_percent
      }));
      setNotes(prev => prev.map(n => (
        n.id === activeNote.id
          ? { ...n, completed_sections: res.data.completed_sections, progress_percent: res.data.progress_percent }
          : n
      )));
      if (advance && activeIdx < (activeNote.sections?.length || 0) - 1) {
        setActiveIdx(activeIdx + 1);
      }
    } catch (err) {
      console.error('Error updating progress:', err);
    } finally {
      setToggling(false);
    }
  };

  // Group sections by module_title preserving order
  const groupByModule = (sections = []) => {
    const groups = [];
    const map = {};
    sections.forEach((sec, idx) => {
      const mod = sec.module_title || 'Module 1';
      if (!map[mod]) {
        map[mod] = { module_title: mod, items: [] };
        groups.push(map[mod]);
      }
      map[mod].items.push({ ...sec, flatIndex: idx });
    });
    return groups;
  };

  const activeSection = activeNote?.sections?.[activeIdx] || null;
  const completedSet = new Set(activeNote?.completed_section_ids || []);

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-8 space-y-8 pb-20">
      <SEO title="Study Notes" />

      <div>
        <h1 className="text-3xl font-black text-slate-800 tracking-tight">Study Notes &amp; Modules</h1>
        <p className="text-slate-500 font-medium text-sm mt-1">
          Read your course notes module by module and track your completion progress.
        </p>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-[#0000FE]"></div>
        </div>
      ) : notes.length === 0 ? (
        <div className="bg-white border border-slate-100 rounded-[32px] p-16 text-center space-y-4 shadow-sm">
          <BookOpen size={36} className="mx-auto text-slate-300" />
          <h2 className="text-xl font-black text-slate-700">No Study Notes Available Yet</h2>
          <p className="text-slate-400 text-sm font-medium">When your instructor publishes notes for your course or unit, they will appear here.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {notes.map((n) => (
            <div key={n.id} className="bg-white border border-slate-100 rounded-[28px] p-7 shadow-sm flex flex-col justify-between space-y-6">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="px-3 py-1 bg-blue-50 text-[#0000FE] rounded-full text-[10px] font-black uppercase tracking-wider">
                    {n.course_name || 'Course Notes'}
                  </span>
                  <span className="text-xs font-black text-emerald-600">{n.progress_percent}% Read</span>
                </div>
                <h2 className="text-xl font-black text-slate-800">{n.title}</h2>
                {(n.semester_name || n.unit_name) && (
                  <p className="text-xs font-bold text-slate-400">
                    {[n.semester_name, n.unit_code ? `${n.unit_code} - ${n.unit_name}` : n.unit_name].filter(Boolean).join(' • ')}
                  </p>
                )}
                {n.description && <p className="text-xs text-slate-500">{n.description}</p>}

                {/* Progress bar */}
                <div className="space-y-1.5 pt-2">
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0000FE] rounded-full transition-all duration-500"
                      style={{ width: `${n.progress_percent}%` }}
                    />
                  </div>
                  <p className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                    <Layers size={12} />
                    {n.completed_sections} of {n.total_sections} sections completed
                  </p>
                </div>
              </div>

              <button
                onClick={() => handleOpenNote(n.id)}
                className="w-full py-3.5 bg-[#0000FE] hover:bg-blue-700 text-white font-black rounded-2xl text-xs uppercase tracking-widest shadow transition-all"
              >
                {n.progress_percent > 0 && n.progress_percent < 100 ? 'Continue Reading' : n.progress_percent === 100 ? 'Review Notes' : 'Start Reading'}
              </button>
            </div>
          ))}
        </div>
      )}

      {activeNote && createPortal(
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-2 sm:p-6">
          <div className="bg-white rounded-[28px] w-full max-w-6xl h-[92vh] shadow-2xl overflow-hidden flex flex-col">
            {/* Top Bar */}
            <div className="p-5 sm:px-8 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4 bg-white">
              <div>
                <h2 className="text-xl font-black text-slate-800">{activeNote.title}</h2>
                <p className="text-xs font-bold text-slate-400 mt-0.5">
                  {[activeNote.course_name, activeNote.semester_name, activeNote.unit_name].filter(Boolean).join(' • ') || 'Study Guide'}
                </p>
              </div>
              <div className="flex items-center gap-4">
                <div className="w-40 hidden sm:block">
                  <div className="flex justify-between text-[10px] font-black text-slate-500 mb-1">
                    <span>PROGRESS</span>
                    <span className="text-[#0000FE]">{activeNote.progress_percent}%</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-[#0000FE] rounded-full transition-all" style={{ width: `${activeNote.progress_percent}%` }} />
                  </div>
                </div>
                {activeNote.source_pdf_path && (
                  <a
                    href={`/backend_php/public/index.php?media_path=${encodeURIComponent(activeNote.source_pdf_path)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-black rounded-xl text-xs flex items-center gap-1.5"
                  >
                    <FileDown size={14} />
                    PDF
                  </a>
                )}
                <button onClick={() => setActiveNote(null)} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-xl">
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Body: Modules Sidebar + Reading Pane */}
            <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-4">
              {/* Modules & Sections Sidebar */}
              <div className="border-r border-slate-100 bg-slate-50/50 overflow-y-auto p-4 space-y-5 lg:col-span-1 max-h-56 lg:max-h-none">
                {groupByModule(activeNote.sections).map((mod, mIdx) => (
                  <div key={mIdx} className="space-y-2">
                    <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400 px-2">{mod.module_title}</h4>
                    <div className="space-y-1">
                      {mod.items.map((sec) => {
                        const isDone = completedSet.has(sec.id);
                        const isCurrent = sec.flatIndex === activeIdx;
                        return (
                          <button
                            key={sec.id}
                            onClick={() => setActiveIdx(sec.flatIndex)}
                            className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 transition-all ${
                              isCurrent ? 'bg-[#0000FE] text-white shadow' : 'text-slate-700 hover:bg-white'
                            }`}
                          >
                            <span className="line-clamp-2">{sec.section_title}</span>
                            {isDone && (
                              <CheckCircle2 size={14} className={`shrink-0 ${isCurrent ? 'text-white' : 'text-emerald-500'}`} />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Active Section Content */}
              <div className="lg:col-span-3 flex flex-col overflow-hidden">
                {activeSection ? (
                  <>
                    <div className="flex-1 overflow-y-auto p-6 sm:p-10 space-y-5">
                      <div>
                        <span className="px-3 py-1 bg-blue-50 text-[#0000FE] rounded-full text-[10px] font-black uppercase tracking-wider">
                          {activeSection.module_title}
                        </span>
                        <h3 className="text-2xl font-black text-slate-800 mt-3">{activeSection.section_title}</h3>
                      </div>
                      <div className="text-slate-700 text-sm sm:text-base leading-relaxed whitespace-pre-line font-medium">
                        {activeSection.content}
                      </div>
                    </div>

                    <div className="p-5 border-t border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3">
                      <button
                        disabled={activeIdx === 0}
                        onClick={() => setActiveIdx(activeIdx - 1)}
                        className="px-4 py-2.5 bg-white border border-slate-200 text-slate-600 font-black rounded-xl text-xs flex items-center gap-1.5 disabled:opacity-40"
                      >
                        <ChevronLeft size={15} />
                        Previous
                      </button>

                      <div className="flex items-center gap-3">
                        {completedSet.has(activeSection.id) ? (
                          <button
                            disabled={toggling}
                            onClick={() => handleToggleSection(activeSection.id, false, false)}
                            className="px-5 py-2.5 bg-emerald-50 border border-emerald-200 text-emerald-700 font-black rounded-xl text-xs flex items-center gap-1.5"
                          >
                            <CheckCircle2 size={15} />
                            Completed (Click to Undo)
                          </button>
                        ) : (
                          <button
                            disabled={toggling}
                            onClick={() => handleToggleSection(activeSection.id, true, true)}
                            className="px-5 py-2.5 bg-[#0000FE] hover:bg-blue-700 text-white font-black rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 shadow"
                          >
                            <CheckCircle2 size={15} />
                            {activeIdx < (activeNote.sections?.length || 0) - 1 ? 'Mark Complete & Next' : 'Mark Section Complete'}
                          </button>
                        )}
                        <button
                          disabled={activeIdx >= (activeNote.sections?.length || 0) - 1}
                          onClick={() => setActiveIdx(activeIdx + 1)}
                          className="px-4 py-2.5 bg-white border border-slate-200 text-slate-600 font-black rounded-xl text-xs flex items-center gap-1.5 disabled:opacity-40"
                        >
                          Next
                          <ChevronRight size={15} />
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="p-10 text-center text-slate-400 font-bold">No sections in this note.</div>
                )}
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default StudentNotes;
