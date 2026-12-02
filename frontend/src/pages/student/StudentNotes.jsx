import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../api';
import SEO from '../../components/SEO';
import {
  BookOpen, CheckCircle2, ChevronLeft, ChevronRight, ChevronDown, ChevronUp,
  Layers, X, FileDown, Menu, Award, Lightbulb, Circle, Check
} from 'lucide-react';

const StudentNotes = () => {
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeNote, setActiveNote] = useState(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [toggling, setToggling] = useState(false);
  const [indexOpen, setIndexOpen] = useState(true);
  const [expandedModules, setExpandedModules] = useState({});
  const [fontSize, setFontSize] = useState('base'); // 'sm' | 'base' | 'lg'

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

  const handleOpenNote = async (noteId) => {
    try {
      const res = await api.get(`/academic/notes/${noteId}/`);
      const full = res.data;
      setActiveNote(full);
      const completed = new Set(full.completed_section_ids || []);
      const firstUnread = (full.sections || []).findIndex(s => !completed.has(s.id));
      const targetIdx = firstUnread >= 0 ? firstUnread : 0;
      setActiveIdx(targetIdx);

      // Expand the active module (and first module) by default like NetAcad Course Index
      const groups = groupByModule(full.sections || []);
      const initialExpanded = {};
      groups.forEach((g, gIdx) => {
        const containsTarget = g.items.some(it => it.flatIndex === targetIdx);
        initialExpanded[g.module_title] = containsTarget || gIdx === 0;
      });
      setExpandedModules(initialExpanded);
    } catch (err) {
      alert('Failed to open study notes.');
    }
  };

  const handleSelectSection = (flatIndex, modTitle) => {
    setActiveIdx(flatIndex);
    setExpandedModules(prev => ({ ...prev, [modTitle]: true }));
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
        const nextIdx = activeIdx + 1;
        setActiveIdx(nextIdx);
        const nextMod = activeNote.sections[nextIdx]?.module_title;
        if (nextMod) setExpandedModules(prev => ({ ...prev, [nextMod]: true }));
      }
    } catch (err) {
      console.error('Error updating progress:', err);
    } finally {
      setToggling(false);
    }
  };

  // NetAcad-style rich content renderer (headings, bullet lists, Key Takeaway callouts)
  const renderRichContent = (rawText) => {
    const blocks = String(rawText || '').split(/\n{2,}/);
    const sizeClass = fontSize === 'sm' ? 'text-sm' : fontSize === 'lg' ? 'text-lg' : 'text-[15.5px]';

    return blocks.map((block, bIdx) => {
      const trimmed = block.trim();
      if (!trimmed) return null;

      // Key Takeaway / Note callout box (NetAcad style)
      if (/^(key takeaway|note|important|tip|example)\s*:/i.test(trimmed)) {
        const colonIdx = trimmed.indexOf(':');
        const label = trimmed.slice(0, colonIdx);
        const body = trimmed.slice(colonIdx + 1).trim();
        return (
          <div key={bIdx} className="my-5 p-4 sm:p-5 rounded-2xl bg-blue-50/80 border-l-4 border-[#0000FE] flex items-start gap-3">
            <Lightbulb size={18} className="text-[#0000FE] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="text-[11px] font-black uppercase tracking-widest text-[#0000FE]">{label}</span>
              <p className={`${sizeClass} text-slate-700 leading-relaxed font-medium whitespace-pre-line`}>{body}</p>
            </div>
          </div>
        );
      }

      // Bullet / numbered list block
      const lines = trimmed.split('\n');
      const isList = lines.every(l => /^\s*([-*•]|\d+[.)])\s+/.test(l));
      if (isList) {
        return (
          <ul key={bIdx} className={`space-y-2.5 my-4 pl-1 ${sizeClass} text-slate-700`}>
            {lines.map((line, lIdx) => {
              const cleanLine = line.replace(/^\s*([-*•]|\d+[.)])\s+/, '');
              return (
                <li key={lIdx} className="flex items-start gap-2.5 leading-relaxed">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0000FE] mt-2.5 shrink-0" />
                  <span>{cleanLine}</span>
                </li>
              );
            })}
          </ul>
        );
      }

      // Short heading line (e.g. "### Heading" or short title ending without period)
      if (trimmed.startsWith('#')) {
        const headingText = trimmed.replace(/^#+\s*/, '');
        return (
          <h4 key={bIdx} className="text-lg font-black text-slate-800 mt-6 mb-2 border-b border-slate-100 pb-1.5">
            {headingText}
          </h4>
        );
      }

      return (
        <p key={bIdx} className={`${sizeClass} text-slate-700 leading-[1.75] font-normal whitespace-pre-line my-3.5`}>
          {trimmed}
        </p>
      );
    });
  };

  const activeSection = activeNote?.sections?.[activeIdx] || null;
  const completedSet = new Set(activeNote?.completed_section_ids || []);
  const moduleGroups = activeNote ? groupByModule(activeNote.sections) : [];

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
            <div key={n.id} className="bg-white border border-slate-100 rounded-[28px] p-7 shadow-sm flex flex-col justify-between space-y-6 hover:shadow-md transition-all">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="px-3 py-1 bg-blue-50 text-[#0000FE] rounded-full text-[10px] font-black uppercase tracking-wider">
                    {n.course_name || 'Course Notes'}
                  </span>
                  <span className={`text-xs font-black ${n.progress_percent === 100 ? 'text-emerald-600' : 'text-[#0000FE]'}`}>
                    {n.progress_percent}% Complete
                  </span>
                </div>
                <h2 className="text-xl font-black text-slate-800">{n.title}</h2>
                {(n.semester_name || n.unit_name) && (
                  <p className="text-xs font-bold text-slate-400">
                    {[n.semester_name, n.unit_code ? `${n.unit_code} - ${n.unit_name}` : n.unit_name].filter(Boolean).join(' • ')}
                  </p>
                )}
                {n.description && <p className="text-xs text-slate-500 line-clamp-2">{n.description}</p>}

                <div className="space-y-1.5 pt-2">
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${n.progress_percent === 100 ? 'bg-emerald-500' : 'bg-[#0000FE]'}`}
                      style={{ width: `${n.progress_percent}%` }}
                    />
                  </div>
                  <p className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                    <Layers size={12} />
                    {n.completed_sections} of {n.total_sections} topics completed
                  </p>
                </div>
              </div>

              <button
                onClick={() => handleOpenNote(n.id)}
                className="w-full py-3.5 bg-[#0000FE] hover:bg-blue-700 text-white font-black rounded-2xl text-xs uppercase tracking-widest shadow transition-all"
              >
                {n.progress_percent > 0 && n.progress_percent < 100 ? 'Resume Course' : n.progress_percent === 100 ? 'Review Course' : 'Launch Course'}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Cisco NetAcad-Style Modularized Course Reader */}
      {activeNote && createPortal(
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-[100] flex items-center justify-center p-0 sm:p-4">
          <div className="bg-white sm:rounded-[24px] w-full max-w-7xl h-full sm:h-[94vh] shadow-2xl overflow-hidden flex flex-col">
            {/* NetAcad Top Navigation Header */}
            <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-900 text-white shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  onClick={() => setIndexOpen(!indexOpen)}
                  className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-all shrink-0"
                  title={indexOpen ? 'Hide Course Index' : 'Show Course Index'}
                >
                  <Menu size={18} />
                </button>
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-blue-300 truncate">
                    {[activeNote.course_name, activeNote.semester_name, activeNote.unit_name].filter(Boolean).join(' › ') || 'Course Reader'}
                  </div>
                  <h2 className="text-sm sm:text-base font-black truncate">{activeNote.title}</h2>
                </div>
              </div>

              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                {/* Font Size Controls */}
                <div className="hidden md:flex items-center bg-white/10 rounded-lg p-0.5 text-[11px] font-black">
                  {['sm', 'base', 'lg'].map((sz, i) => (
                    <button
                      key={sz}
                      onClick={() => setFontSize(sz)}
                      className={`px-2 py-1 rounded-md transition-all ${fontSize === sz ? 'bg-white text-slate-900' : 'text-white/70 hover:text-white'}`}
                    >
                      {i === 0 ? 'A-' : i === 1 ? 'A' : 'A+'}
                    </button>
                  ))}
                </div>

                {/* Overall Progress Pill */}
                <div className="hidden sm:flex items-center gap-2 bg-white/10 px-3 py-1.5 rounded-lg">
                  <div className="w-20 h-1.5 bg-white/20 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-400 rounded-full transition-all" style={{ width: `${activeNote.progress_percent}%` }} />
                  </div>
                  <span className="text-xs font-black text-emerald-300">{activeNote.progress_percent}%</span>
                </div>

                {activeNote.source_pdf_path && (
                  <a
                    href={`/backend_php/public/index.php?media_path=${encodeURIComponent(activeNote.source_pdf_path)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 py-1.5 bg-white/10 hover:bg-white/20 text-white font-bold rounded-lg text-xs flex items-center gap-1"
                  >
                    <FileDown size={14} />
                    <span className="hidden sm:inline">PDF</span>
                  </a>
                )}
                <button
                  onClick={() => setActiveNote(null)}
                  className="p-2 text-white/70 hover:text-white hover:bg-white/10 rounded-lg transition-all"
                  title="Close Course Reader"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Split-Pane Body: NetAcad Course Index + Reading Canvas */}
            <div className="flex-1 flex overflow-hidden bg-[#f8fafc]">
              {/* Left Collapsible Course Index Drawer */}
              {indexOpen && (
                <aside className="w-72 sm:w-80 border-r border-slate-200 bg-white overflow-y-auto shrink-0 flex flex-col">
                  <div className="p-4 border-b border-slate-100 bg-slate-50/70">
                    <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-slate-500">
                      <span>Course Index</span>
                      <span className="text-[#0000FE]">{activeNote.completed_sections}/{activeNote.total_sections} Topics</span>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {moduleGroups.map((mod, mIdx) => {
                      const isExpanded = Boolean(expandedModules[mod.module_title]);
                      const modDoneCount = mod.items.filter(it => completedSet.has(it.id)).length;
                      const modComplete = modDoneCount === mod.items.length && mod.items.length > 0;

                      return (
                        <div key={mIdx}>
                          <button
                            type="button"
                            onClick={() => setExpandedModules(prev => ({ ...prev, [mod.module_title]: !prev[mod.module_title] }))}
                            className="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 transition-colors"
                          >
                            <div className="min-w-0">
                              <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block">
                                Module {mIdx + 1} &bull; {modDoneCount}/{mod.items.length}
                              </span>
                              <span className="text-xs font-black text-slate-800 line-clamp-2">{mod.module_title}</span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {modComplete && <CheckCircle2 size={15} className="text-emerald-500" />}
                              {isExpanded ? <ChevronUp size={16} className="text-slate-400" /> : <ChevronDown size={16} className="text-slate-400" />}
                            </div>
                          </button>

                          {isExpanded && (
                            <div className="bg-slate-50/50 pb-2">
                              {mod.items.map((sec, sIdx) => {
                                const isDone = completedSet.has(sec.id);
                                const isCurrent = sec.flatIndex === activeIdx;
                                return (
                                  <button
                                    key={sec.id}
                                    onClick={() => handleSelectSection(sec.flatIndex, mod.module_title)}
                                    className={`w-full text-left pl-5 pr-4 py-2.5 text-xs flex items-center gap-2.5 border-l-4 transition-all ${
                                      isCurrent
                                        ? 'border-[#0000FE] bg-blue-50/80 text-[#0000FE] font-black'
                                        : 'border-transparent text-slate-600 hover:bg-white font-semibold'
                                    }`}
                                  >
                                    {isDone ? (
                                      <span className="w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                                        <Check size={10} strokeWidth={3} />
                                      </span>
                                    ) : (
                                      <Circle size={14} className={`shrink-0 ${isCurrent ? 'text-[#0000FE]' : 'text-slate-300'}`} />
                                    )}
                                    <span className="line-clamp-2">
                                      {mIdx + 1}.{sIdx + 1} {sec.section_title}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </aside>
              )}

              {/* Right Reading Canvas */}
              <main className="flex-1 flex flex-col overflow-hidden">
                {activeSection ? (
                  <>
                    <div className="flex-1 overflow-y-auto px-5 py-8 sm:px-12 sm:py-10">
                      <div className="max-w-3xl mx-auto bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-10 shadow-xs">
                        {/* Topic Breadcrumb & Status */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-5 mb-6 border-b border-slate-100">
                          <span className="text-[11px] font-black uppercase tracking-widest text-[#0000FE]">
                            {activeSection.module_title}
                          </span>
                          {completedSet.has(activeSection.id) && (
                            <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                              <CheckCircle2 size={12} /> Completed
                            </span>
                          )}
                        </div>

                        <h3 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mb-6">
                          {activeSection.section_title}
                        </h3>

                        <div>{renderRichContent(activeSection.content)}</div>

                        {activeNote.progress_percent === 100 && activeIdx === (activeNote.sections?.length || 0) - 1 && (
                          <div className="mt-8 p-5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-3 text-emerald-800">
                            <Award size={24} className="text-emerald-600 shrink-0" />
                            <div>
                              <h5 className="text-sm font-black">Course Notes Completed (100%)</h5>
                              <p className="text-xs font-medium text-emerald-700">Great job! You have read every module and topic in this study guide.</p>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* NetAcad Bottom Navigation Bar */}
                    <div className="px-5 sm:px-8 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
                      <button
                        disabled={activeIdx === 0}
                        onClick={() => setActiveIdx(activeIdx - 1)}
                        className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-black rounded-xl text-xs flex items-center gap-1.5 disabled:opacity-40 transition-all"
                      >
                        <ChevronLeft size={15} />
                        Previous
                      </button>

                      <span className="text-xs font-bold text-slate-400 hidden sm:inline">
                        Topic {activeIdx + 1} of {activeNote.sections?.length || 0}
                      </span>

                      <div className="flex items-center gap-2.5">
                        {completedSet.has(activeSection.id) ? (
                          <button
                            disabled={toggling}
                            onClick={() => handleToggleSection(activeSection.id, false, false)}
                            className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 text-emerald-700 font-black rounded-xl text-xs flex items-center gap-1.5"
                          >
                            <CheckCircle2 size={15} />
                            Completed
                          </button>
                        ) : (
                          <button
                            disabled={toggling}
                            onClick={() => handleToggleSection(activeSection.id, true, true)}
                            className="px-5 py-2.5 bg-[#0000FE] hover:bg-blue-700 text-white font-black rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 shadow transition-all"
                          >
                            <CheckCircle2 size={15} />
                            {activeIdx < (activeNote.sections?.length || 0) - 1 ? 'Mark Complete & Next' : 'Finish Course'}
                          </button>
                        )}
                        <button
                          disabled={activeIdx >= (activeNote.sections?.length || 0) - 1}
                          onClick={() => setActiveIdx(activeIdx + 1)}
                          className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-black rounded-xl text-xs flex items-center gap-1.5 disabled:opacity-40 transition-all"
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
              </main>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default StudentNotes;
