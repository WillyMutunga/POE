import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';
import {
  BookOpen, Plus, Sparkles, FileUp, Trash2, Edit3, Save, X, Loader2, CheckCircle2, Layers, Users, Printer, Search
} from 'lucide-react';

const StudyNotes = () => {
  const { user } = useAuth();
  const [notes, setNotes] = useState([]);
  const [courses, setCourses] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [units, setUnits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [success, setSuccess] = useState(null);

  const [showModal, setShowModal] = useState(false);
  const [editingNote, setEditingNote] = useState(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [courseId, setCourseId] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [sourceType, setSourceType] = useState('AI');
  const [sourcePdfPath, setSourcePdfPath] = useState('');
  const [sections, setSections] = useState([]);

  // AI & PDF generation states
  const [genMode, setGenMode] = useState('ai'); // 'ai' | 'pdf'
  const [aiPrompt, setAiPrompt] = useState('');
  const [numModules, setNumModules] = useState(3);
  const [level, setLevel] = useState('College / Practical');
  const [pdfFile, setPdfFile] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [courseFilter, setCourseFilter] = useState('');
  const [progressModal, setProgressModal] = useState(null);
  const [loadingProgress, setLoadingProgress] = useState(false);

  useEffect(() => {
    fetchNotes();
    fetchCourses();
  }, []);

  const fetchNotes = async () => {
    setLoading(true);
    try {
      const res = await api.get('/academic/notes/');
      setNotes(res.data || []);
    } catch (err) {
      console.error('Error fetching study notes:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchCourses = async () => {
    try {
      const url = user?.role === 'INSTRUCTOR' ? '/academic/short-courses/' : '/academic/courses/';
      const res = await api.get(url);
      setCourses(res.data || []);
    } catch (err) {
      console.error('Error fetching courses:', err);
    }
  };

  const fetchCourseChildren = async (cid) => {
    if (!cid) {
      setSemesters([]);
      setUnits([]);
      return;
    }
    try {
      const [sRes, uRes] = await Promise.all([
        api.get(`/academic/semesters/?course=${cid}`),
        api.get(`/academic/units/?course=${cid}`)
      ]);
      setSemesters(sRes.data || []);
      setUnits(uRes.data || []);
    } catch (err) {
      console.error('Error loading modules/units:', err);
    }
  };

  const handleOpenCreate = () => {
    setEditingNote(null);
    setTitle('');
    setDescription('');
    setCourseId('');
    setSemesterId('');
    setUnitId('');
    setSemesters([]);
    setUnits([]);
    setIsPublished(true);
    setSourceType('AI');
    setSourcePdfPath('');
    setAiPrompt('');
    setPdfFile(null);
    setSections([{ module_title: 'Module 1: Introduction', section_title: 'Overview', content: '' }]);
    setShowModal(true);
  };

  const handleOpenEdit = async (note) => {
    try {
      const res = await api.get(`/academic/notes/${note.id}/`);
      const full = res.data;
      setEditingNote(full);
      setTitle(full.title || '');
      setDescription(full.description || '');
      const cid = full.course ? String(full.course) : '';
      setCourseId(cid);
      setSemesterId(full.semester ? String(full.semester) : '');
      setUnitId(full.unit ? String(full.unit) : '');
      fetchCourseChildren(cid);
      setIsPublished(Boolean(full.is_published));
      setSourceType(full.source_type || 'AI');
      setSourcePdfPath(full.source_pdf_path || '');
      setSections(full.sections?.length ? full.sections : [{ module_title: 'Module 1', section_title: 'Section 1', content: '' }]);
      setShowModal(true);
    } catch (err) {
      alert('Failed to load study note details.');
    }
  };

  const handleAiGenerate = async () => {
    if (!aiPrompt.trim()) {
      alert('Please enter a topic or prompt for the notes.');
      return;
    }
    setGenerating(true);
    try {
      const res = await api.post('/academic/notes/ai-generate/', {
        prompt: aiPrompt.trim(),
        num_modules: parseInt(numModules, 10) || 3,
        level
      });
      if (!title.trim() && res.data?.title) setTitle(res.data.title);
      if (!description.trim() && res.data?.description) setDescription(res.data.description);
      if (Array.isArray(res.data?.sections) && res.data.sections.length > 0) {
        setSections(res.data.sections);
        setSourceType('AI');
      }
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to generate study notes.');
    } finally {
      setGenerating(false);
    }
  };

  const handlePdfUpload = async () => {
    if (!pdfFile) {
      alert('Please choose a PDF file first.');
      return;
    }
    setGenerating(true);
    try {
      const fd = new FormData();
      fd.append('pdf_file', pdfFile);
      fd.append('num_modules', String(parseInt(numModules, 10) || 4));
      const res = await api.post('/academic/notes/upload-pdf/', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      if (!title.trim() && res.data?.title) setTitle(res.data.title);
      if (!description.trim() && res.data?.description) setDescription(res.data.description);
      if (res.data?.source_pdf_path) setSourcePdfPath(res.data.source_pdf_path);
      if (Array.isArray(res.data?.sections) && res.data.sections.length > 0) {
        setSections(res.data.sections);
        setSourceType('PDF');
      }
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to process PDF notes.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      alert('Please enter a title.');
      return;
    }
    setSaving(true);
    const payload = {
      title: title.trim(),
      description: description.trim(),
      course: courseId ? parseInt(courseId, 10) : null,
      semester: semesterId ? parseInt(semesterId, 10) : null,
      unit: unitId ? parseInt(unitId, 10) : null,
      is_published: isPublished,
      source_type: sourceType,
      source_pdf_path: sourcePdfPath || null,
      sections
    };
    try {
      if (editingNote) {
        await api.put(`/academic/notes/${editingNote.id}/`, payload);
        setSuccess('Study notes updated!');
      } else {
        await api.post('/academic/notes/', payload);
        setSuccess('Study notes published!');
      }
      setShowModal(false);
      fetchNotes();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to save study notes.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete these study notes and all student reading progress?')) return;
    try {
      await api.delete(`/academic/notes/${id}/`);
      fetchNotes();
    } catch (err) {
      alert('Failed to delete study notes.');
    }
  };

  const updateSection = (idx, field, val) => {
    setSections(prev => prev.map((s, i) => (i === idx ? { ...s, [field]: val } : s)));
  };

  const handleOpenProgress = async (note) => {
    setProgressModal({ note_title: note.title, total_sections: note.total_sections, students: [] });
    setLoadingProgress(true);
    try {
      const res = await api.get(`/academic/notes/${note.id}/student-progress/`);
      setProgressModal(res.data);
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to load student progress.');
      setProgressModal(null);
    } finally {
      setLoadingProgress(false);
    }
  };

  const escapeHtml = (str) => String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const handlePrintNote = async (note) => {
    try {
      const res = await api.get(`/academic/notes/${note.id}/`);
      const full = res.data;
      const win = window.open('', '_blank', 'width=960,height=1050');
      if (!win) {
        alert('Please allow pop-ups to print or save as PDF.');
        return;
      }
      const logoUrl = `${window.location.origin}/logo.png`;
      const groups = [];
      const map = {};
      (full.sections || []).forEach(sec => {
        const mod = sec.module_title || 'Module 1';
        if (!map[mod]) { map[mod] = { module_title: mod, items: [] }; groups.push(map[mod]); }
        map[mod].items.push(sec);
      });
      const bodyHtml = groups.map((mod, mIdx) => {
        const secsHtml = mod.items.map((sec, sIdx) => `
          <div class="sec">
            <h4>${mIdx + 1}.${sIdx + 1} ${escapeHtml(sec.section_title)}</h4>
            <div class="content">${escapeHtml(sec.content).replace(/\n/g, '<br/>')}</div>
          </div>
        `).join('');
        return `<div class="mod"><h3>Module ${mIdx + 1}: ${escapeHtml(mod.module_title)}</h3>${secsHtml}</div>`;
      }).join('');
      win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8" /><title>${escapeHtml(full.title)}</title><style>@page{size:A4;margin:16mm 15mm;}body{font-family:'Segoe UI',Arial,sans-serif;color:#1e293b;margin:0;padding:20px;font-size:12px;line-height:1.6;}.toolbar{display:flex;justify-content:flex-end;margin-bottom:16px;}.btn{background:#0000FE;color:#fff;border:none;padding:10px 18px;border-radius:8px;font-weight:700;cursor:pointer;}.header{display:flex;align-items:center;gap:16px;border-bottom:3px double #0000FE;padding-bottom:12px;margin-bottom:16px;}.header img{width:58px;height:58px;object-fit:contain;}.header h1{margin:0;font-size:17px;color:#0000FE;text-transform:uppercase;}.header p{margin:2px 0 0;font-size:11px;color:#475569;}.title-box{background:#f8fafc;border:1px solid #cbd5e1;padding:10px 14px;border-radius:6px;margin-bottom:16px;}.title-box h2{margin:0;font-size:15px;}.mod h3{color:#0000FE;border-bottom:1px solid #cbd5e1;padding-bottom:4px;font-size:14px;}.sec{margin:10px 0 14px;page-break-inside:avoid;}.sec h4{margin:0 0 4px;font-size:13px;}@media print{.toolbar{display:none!important;}body{padding:0;}}</style></head><body><div class="toolbar"><button class="btn" onclick="window.print()">Print / Save as PDF</button></div><div class="header"><img src="${logoUrl}" alt="Logo" onerror="this.style.display='none'" /><div><h1>HEADWAY COLLEGE OF PROFESSIONAL STUDIES</h1><p>Learning for Global Relevance &bull; Modularized Study Guide</p></div></div><div class="title-box"><h2>${escapeHtml(full.title)}</h2><p style="margin:4px 0 0;font-size:11px;color:#475569;">${escapeHtml([full.course_name, full.semester_name, full.unit_name].filter(Boolean).join(' • ') || 'Study Guide')}</p></div>${bodyHtml}</body></html>`);
      win.document.close();
    } catch (err) {
      alert('Failed to load study guide for printing.');
    }
  };

  const courseOptions = Array.from(new Set(notes.map(n => n.course_name).filter(Boolean)));
  const filteredNotes = notes.filter(n => {
    const matchesSearch = !searchTerm.trim() ||
      n.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (n.unit_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (n.course_name || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCourse = !courseFilter || n.course_name === courseFilter;
    return matchesSearch && matchesCourse;
  });

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-slate-800 tracking-tight">Modularized Study Notes</h1>
          <p className="text-slate-500 font-medium">Generate humanized notes with AI or upload a PDF to auto-build modules and track student reading progress.</p>
        </div>
        <button
          onClick={handleOpenCreate}
          className="flex items-center gap-2 px-5 py-3.5 bg-[#0000FE] text-white font-black rounded-xl shadow-lg hover:bg-blue-700 text-xs uppercase tracking-wider transition-all shrink-0"
        >
          <Plus size={16} />
          Create Study Notes
        </button>
      </div>

      {success && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-4 rounded-xl flex items-center gap-3 font-bold text-sm">
          <CheckCircle2 size={18} />
          {success}
        </div>
      )}

      {notes.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search study notes, courses, or units..."
              className="w-full pl-9 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-[#0000FE]"
            />
          </div>
          {courseOptions.length > 0 && (
            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className="px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none"
            >
              <option value="">All Courses</option>
              {courseOptions.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          )}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-20">
          <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-[#0000FE]"></div>
        </div>
      ) : filteredNotes.length === 0 ? (
        <div className="bg-white border border-slate-100 rounded-[28px] p-14 text-center space-y-3">
          <BookOpen size={36} className="mx-auto text-slate-300" />
          <h2 className="text-lg font-black text-slate-700">No Study Notes Found</h2>
          <p className="text-xs font-bold text-slate-400">Create your first AI-humanized or PDF-modularized notes for students.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredNotes.map((n) => (
            <div key={n.id} className="bg-white border border-slate-100 rounded-[28px] p-6 shadow-sm flex flex-col justify-between space-y-6">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="px-3 py-1 bg-blue-50 text-[#0000FE] rounded-full text-[10px] font-black uppercase tracking-wider">
                    {n.source_type === 'PDF' ? 'PDF Modularized' : 'AI Humanized'}
                  </span>
                  <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${n.is_published ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                    {n.is_published ? 'Visible to Students' : 'Draft'}
                  </span>
                </div>
                <h3 className="text-lg font-black text-slate-800 line-clamp-2">{n.title}</h3>
                {(n.course_name || n.semester_name || n.unit_name) && (
                  <p className="text-xs font-bold text-blue-600 line-clamp-1">
                    {[n.course_name, n.semester_name, n.unit_name].filter(Boolean).join(' • ')}
                  </p>
                )}
                {n.description && <p className="text-xs text-slate-500 line-clamp-2">{n.description}</p>}
                <p className="text-xs font-bold text-slate-400 flex items-center gap-1.5">
                  <Layers size={13} />
                  {n.total_sections} Sections
                </p>
              </div>
              <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  onClick={() => handleOpenProgress(n)}
                  className="px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 font-black text-xs rounded-xl flex items-center gap-1.5"
                  title="View Student Reading Progress"
                >
                  <Users size={13} />
                  Progress
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handlePrintNote(n)}
                    className="p-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-xl"
                    title="Print / Save Study Guide"
                  >
                    <Printer size={14} />
                  </button>
                  <button
                    onClick={() => handleOpenEdit(n)}
                    className="px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 font-black text-xs rounded-xl flex items-center gap-1.5"
                  >
                    <Edit3 size={13} />
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(n.id)}
                    className="p-2 bg-red-50 hover:bg-red-100 text-red-500 rounded-xl"
                    title="Delete"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && createPortal(
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-[32px] w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="p-6 sm:p-8 border-b border-slate-100 flex justify-between items-center sticky top-0 bg-white z-10">
              <div>
                <h2 className="text-2xl font-black text-slate-800">{editingNote ? 'Edit Study Notes' : 'Create Modularized Study Notes'}</h2>
                <p className="text-xs font-bold text-slate-500 mt-1">Generate humanized modules via AI or upload a local PDF.</p>
              </div>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6">
              {/* Target Scope */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Course / Short Course</label>
                  <select
                    value={courseId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCourseId(val);
                      setSemesterId('');
                      setUnitId('');
                      fetchCourseChildren(val);
                    }}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl font-bold text-xs text-slate-700 outline-none"
                  >
                    <option value="">All Students (General)</option>
                    {courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Module / Semester</label>
                  <select
                    value={semesterId}
                    onChange={(e) => { setSemesterId(e.target.value); setUnitId(''); }}
                    disabled={!courseId || semesters.length === 0}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl font-bold text-xs text-slate-700 outline-none disabled:opacity-50"
                  >
                    <option value="">All Modules</option>
                    {semesters.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Specific Unit</label>
                  <select
                    value={unitId}
                    onChange={(e) => setUnitId(e.target.value)}
                    disabled={!courseId || units.length === 0}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl font-bold text-xs text-slate-700 outline-none disabled:opacity-50"
                  >
                    <option value="">All Units</option>
                    {units
                      .filter(u => !semesterId || String(u.semester_id) === String(semesterId))
                      .map(u => <option key={u.id} value={u.id}>{u.code ? `${u.code} - ` : ''}{u.name}</option>)}
                  </select>
                </div>
              </div>

              {/* AI / PDF Generator Box */}
              <div className="bg-gradient-to-br from-blue-50 to-indigo-50/70 p-5 rounded-2xl border border-blue-100 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex bg-white p-1 rounded-xl border border-blue-100">
                    <button
                      type="button"
                      onClick={() => setGenMode('ai')}
                      className={`px-3.5 py-2 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all ${
                        genMode === 'ai' ? 'bg-[#0000FE] text-white' : 'text-slate-600'
                      }`}
                    >
                      <Sparkles size={14} />
                      AI Humanized Notes
                    </button>
                    <button
                      type="button"
                      onClick={() => setGenMode('pdf')}
                      className={`px-3.5 py-2 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all ${
                        genMode === 'pdf' ? 'bg-[#0000FE] text-white' : 'text-slate-600'
                      }`}
                    >
                      <FileUp size={14} />
                      Upload PDF &amp; Modularize
                    </button>
                  </div>
                  <select
                    value={numModules}
                    onChange={(e) => setNumModules(e.target.value)}
                    className="px-3 py-2 bg-white border border-blue-100 rounded-xl text-xs font-black text-slate-700 outline-none"
                  >
                    <option value={2}>2 Modules</option>
                    <option value={3}>3 Modules</option>
                    <option value={4}>4 Modules</option>
                    <option value={5}>5 Modules</option>
                    <option value={6}>6 Modules</option>
                  </select>
                </div>

                {genMode === 'ai' ? (
                  <div className="space-y-3">
                    <textarea
                      rows={2}
                      value={aiPrompt}
                      onChange={(e) => setAiPrompt(e.target.value)}
                      placeholder="Describe the topic (e.g. Infection Prevention and Control protocols for healthcare support staff)..."
                      className="w-full px-4 py-3 bg-white border border-blue-100 rounded-xl text-xs font-bold text-slate-700 outline-none resize-none"
                    />
                    <div className="flex flex-wrap items-center gap-3">
                      <select
                        value={level}
                        onChange={(e) => setLevel(e.target.value)}
                        className="px-3 py-2.5 bg-white border border-blue-100 rounded-xl text-xs font-black text-slate-700 outline-none"
                      >
                        <option value="Beginner / Certificate">Beginner / Certificate</option>
                        <option value="College / Practical">College / Practical</option>
                        <option value="Advanced / Diploma">Advanced / Diploma</option>
                      </select>
                      <button
                        type="button"
                        disabled={generating}
                        onClick={handleAiGenerate}
                        className="ml-auto px-5 py-2.5 bg-[#0000FE] hover:bg-blue-700 text-white font-black rounded-xl text-xs uppercase tracking-wider flex items-center gap-2 disabled:opacity-50"
                      >
                        {generating ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                        {generating ? 'Generating & Humanizing...' : 'Generate Humanized Modules'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                      className="flex-1 px-4 py-2.5 bg-white border border-blue-100 rounded-xl text-xs font-bold text-slate-700"
                    />
                    <button
                      type="button"
                      disabled={generating}
                      onClick={handlePdfUpload}
                      className="px-5 py-2.5 bg-[#0000FE] hover:bg-blue-700 text-white font-black rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-50 shrink-0"
                    >
                      {generating ? <Loader2 size={14} className="animate-spin" /> : <FileUp size={14} />}
                      {generating ? 'Extracting & Modularizing...' : 'Extract & Build Modules'}
                    </button>
                  </div>
                )}
              </div>

              {/* Title & Description */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Study Notes Title</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Healthcare Support Services - Module Notes"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl font-bold text-sm outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Short Description</label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Brief overview for students..."
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl font-bold text-sm outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-100 cursor-pointer">
                <div>
                  <span className="text-xs font-black text-slate-700 uppercase tracking-wider">Visible to Students</span>
                  <p className="text-[10px] text-slate-400 font-bold">Students in the selected course/unit can read modules and track progress.</p>
                </div>
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                  className="w-5 h-5 accent-[#0000FE] rounded"
                />
              </label>

              {/* Modules & Sections Editor */}
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider">Modules &amp; Sections ({sections.length})</h3>
                  <button
                    type="button"
                    onClick={() => setSections(prev => [...prev, { module_title: prev[prev.length - 1]?.module_title || 'Module 1', section_title: `Section ${prev.length + 1}`, content: '' }])}
                    className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-black text-xs rounded-lg flex items-center gap-1"
                  >
                    <Plus size={13} />
                    Add Section
                  </button>
                </div>

                <div className="space-y-4">
                  {sections.map((sec, idx) => (
                    <div key={idx} className="p-4 bg-slate-50/70 border border-slate-100 rounded-2xl space-y-3">
                      <div className="flex items-center gap-3">
                        <span className="w-7 h-7 rounded-full bg-[#0000FE] text-white flex items-center justify-center font-black text-xs shrink-0">{idx + 1}</span>
                        <input
                          type="text"
                          value={sec.module_title}
                          onChange={(e) => updateSection(idx, 'module_title', e.target.value)}
                          placeholder="Module Title (e.g. Module 1: Basics)"
                          className="flex-1 px-3 py-2 bg-white border border-slate-100 rounded-xl text-xs font-black text-blue-700 outline-none"
                        />
                        <input
                          type="text"
                          value={sec.section_title}
                          onChange={(e) => updateSection(idx, 'section_title', e.target.value)}
                          placeholder="Section Title"
                          className="flex-1 px-3 py-2 bg-white border border-slate-100 rounded-xl text-xs font-bold text-slate-700 outline-none"
                        />
                        {sections.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setSections(prev => prev.filter((_, i) => i !== idx))}
                            className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={4}
                        value={sec.content}
                        onChange={(e) => updateSection(idx, 'content', e.target.value)}
                        placeholder="Humanized section notes..."
                        className="w-full px-4 py-3 bg-white border border-slate-100 rounded-xl text-xs font-medium text-slate-700 outline-none leading-relaxed"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex gap-3 sticky bottom-0 bg-white">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 py-3.5 bg-slate-100 text-slate-600 font-black rounded-xl text-xs uppercase tracking-wider"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-3.5 bg-[#0000FE] hover:bg-blue-700 text-white font-black rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                  Save Study Notes
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Student Reading Progress Modal */}
      {progressModal && createPortal(
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-[32px] w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
            <div className="p-6 sm:p-8 border-b border-slate-100 flex justify-between items-center">
              <div>
                <h2 className="text-xl font-black text-slate-800">Student Reading Progress</h2>
                <p className="text-xs font-bold text-slate-500 mt-0.5">{progressModal.note_title} &bull; {progressModal.total_sections} Sections</p>
              </div>
              <button onClick={() => setProgressModal(null)} className="text-slate-400 hover:text-slate-600 p-1">
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 sm:p-8">
              {loadingProgress ? (
                <div className="flex justify-center py-12">
                  <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-[#0000FE]"></div>
                </div>
              ) : (progressModal.students || []).length === 0 ? (
                <div className="p-10 text-center bg-slate-50 rounded-2xl border border-slate-100 text-xs font-bold text-slate-400">
                  No enrolled students found for this study guide yet.
                </div>
              ) : (
                <div className="border border-slate-100 rounded-2xl overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-black uppercase text-slate-400">
                        <th className="px-5 py-3.5">Student</th>
                        <th className="px-5 py-3.5">Reg No / Email</th>
                        <th className="px-5 py-3.5">Sections</th>
                        <th className="px-5 py-3.5 w-44">Progress</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {progressModal.students.map((st) => (
                        <tr key={st.id} className="hover:bg-slate-50/50">
                          <td className="px-5 py-3.5 font-black text-slate-800">{st.name}</td>
                          <td className="px-5 py-3.5 font-mono text-slate-500">{st.registration_number || st.email}</td>
                          <td className="px-5 py-3.5 font-bold text-slate-600">{st.completed_sections} / {st.total_sections}</td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${st.progress_percent === 100 ? 'bg-emerald-500' : 'bg-[#0000FE]'}`}
                                  style={{ width: `${st.progress_percent}%` }}
                                />
                              </div>
                              <span className="font-black text-slate-700 w-9 text-right">{st.progress_percent}%</span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default StudyNotes;
