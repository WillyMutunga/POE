import React, { useEffect, useMemo, useState } from 'react';
import api from '../../api';
import {
  FileText, Search, Eye, Clock, CheckCircle2, AlertCircle,
  GraduationCap, Download, School as SchoolIcon, Layers,
  BookOpen, ChevronRight, ArrowLeft, LayoutGrid, List, ShieldCheck
} from 'lucide-react';
import { Link } from 'react-router-dom';

const AdminPortfolioList = () => {
  const [portfolios, setPortfolios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [viewMode, setViewMode] = useState('hierarchy'); // 'hierarchy' | 'table'

  // Drill-down selections
  const [selectedSchoolKey, setSelectedSchoolKey] = useState(null);
  const [selectedCourseKey, setSelectedCourseKey] = useState(null);
  const [selectedModuleKey, setSelectedModuleKey] = useState(null);
  const [selectedUnitKey, setSelectedUnitKey] = useState(null);
  const [selectedStudentKey, setSelectedStudentKey] = useState(null);

  useEffect(() => {
    const fetchPortfolios = async () => {
      try {
        const response = await api.get('/poe/portfolios/');
        setPortfolios(response.data || []);
      } catch (error) {
        console.error('Error fetching portfolios:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchPortfolios();
  }, []);

  const handleDownload = async (portfolioId, identifier) => {
    try {
      const response = await api.get(`/poe/portfolios/${portfolioId}/download_pdf/`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${identifier || 'Portfolio'}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      console.error('Download failed:', error);
      alert('Failed to download PDF');
    }
  };

  const getStudentIdentifier = (p) => {
    if (p.learner_cdacc_registration_number) {
      return { primary: p.learner_cdacc_registration_number, isCdacc: true, secondary: p.learner_registration_number };
    }
    return { primary: p.learner_registration_number || 'N/A', isCdacc: false, secondary: null };
  };

  const getInitials = (name) => {
    const parts = String(name || 'ST').trim().split(/\s+/);
    return (parts[0]?.[0] || '') + (parts[1]?.[0] || '');
  };

  const stats = useMemo(() => {
    const total = portfolios.length;
    const evaluated = portfolios.filter(p => p.status === 'EVALUATED').length;
    const submitted = portfolios.filter(p => p.status === 'SUBMITTED').length;
    const attention = portfolios.filter(p => p.status === 'REDO' || p.status === 'DRAFT').length;
    return { total, evaluated, submitted, attention };
  }, [portfolios]);

  const filteredPortfolios = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return portfolios.filter(p => {
      const matchesSearch = !q ||
        (p.title || '').toLowerCase().includes(q) ||
        (p.learner_display || '').toLowerCase().includes(q) ||
        (p.learner_cdacc_registration_number || '').toLowerCase().includes(q) ||
        (p.learner_registration_number || '').toLowerCase().includes(q) ||
        (p.unit_display || '').toLowerCase().includes(q) ||
        (p.course_name || '').toLowerCase().includes(q) ||
        (p.school_name || '').toLowerCase().includes(q) ||
        (p.semester_name || '').toLowerCase().includes(q);
      const matchesStatus = statusFilter === '' || p.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [portfolios, searchTerm, statusFilter]);

  const countStatus = (list) => ({
    evaluated: list.filter(p => p.status === 'EVALUATED').length,
    submitted: list.filter(p => p.status === 'SUBMITTED').length,
    redo: list.filter(p => p.status === 'REDO').length,
  });

  // Build nested hierarchy: School -> Course -> Module -> Unit -> Student -> Portfolios
  const hierarchy = useMemo(() => {
    const schoolsMap = {};
    filteredPortfolios.forEach((p) => {
      const sKey = String(p.school_id ?? p.school_name ?? 'unassigned_school');
      const sName = p.school_name || 'Unassigned School';
      if (!schoolsMap[sKey]) {
        schoolsMap[sKey] = { key: sKey, name: sName, courses: {}, items: [], studentSet: new Set() };
      }
      schoolsMap[sKey].items.push(p);
      schoolsMap[sKey].studentSet.add(p.learner);

      const cKey = String(p.course_id ?? p.course_name ?? 'unassigned_course');
      const cName = p.course_name || 'Unassigned Course';
      if (!schoolsMap[sKey].courses[cKey]) {
        schoolsMap[sKey].courses[cKey] = { key: cKey, name: cName, level: p.course_level, modules: {}, items: [], studentSet: new Set() };
      }
      schoolsMap[sKey].courses[cKey].items.push(p);
      schoolsMap[sKey].courses[cKey].studentSet.add(p.learner);

      const mKey = String(p.semester_id ?? p.semester_name ?? 'unassigned_module');
      const mName = p.semester_name || 'Unassigned Module';
      if (!schoolsMap[sKey].courses[cKey].modules[mKey]) {
        schoolsMap[sKey].courses[cKey].modules[mKey] = { key: mKey, name: mName, units: {}, items: [], studentSet: new Set() };
      }
      schoolsMap[sKey].courses[cKey].modules[mKey].items.push(p);
      schoolsMap[sKey].courses[cKey].modules[mKey].studentSet.add(p.learner);

      const uKey = String(p.unit ?? p.unit_display ?? 'unassigned_unit');
      const uName = p.unit_display || 'Unassigned Unit';
      if (!schoolsMap[sKey].courses[cKey].modules[mKey].units[uKey]) {
        schoolsMap[sKey].courses[cKey].modules[mKey].units[uKey] = { key: uKey, name: uName, code: p.unit_code, students: {}, items: [] };
      }
      schoolsMap[sKey].courses[cKey].modules[mKey].units[uKey].items.push(p);

      const stKey = String(p.learner);
      if (!schoolsMap[sKey].courses[cKey].modules[mKey].units[uKey].students[stKey]) {
        const ident = getStudentIdentifier(p);
        schoolsMap[sKey].courses[cKey].modules[mKey].units[uKey].students[stKey] = {
          key: stKey,
          name: p.learner_display,
          primaryId: ident.primary,
          isCdacc: ident.isCdacc,
          secondaryId: ident.secondary,
          portfolios: []
        };
      }
      schoolsMap[sKey].courses[cKey].modules[mKey].units[uKey].students[stKey].portfolios.push(p);
    });
    return schoolsMap;
  }, [filteredPortfolios]);

  const activeSchool = selectedSchoolKey ? hierarchy[selectedSchoolKey] : null;
  const activeCourse = activeSchool && selectedCourseKey ? activeSchool.courses[selectedCourseKey] : null;
  const activeModule = activeCourse && selectedModuleKey ? activeCourse.modules[selectedModuleKey] : null;
  const activeUnit = activeModule && selectedUnitKey ? activeModule.units[selectedUnitKey] : null;
  const activeStudent = activeUnit && selectedStudentKey ? activeUnit.students[selectedStudentKey] : null;

  const resetToLevel = (level) => {
    if (level === 'root') {
      setSelectedSchoolKey(null);
      setSelectedCourseKey(null);
      setSelectedModuleKey(null);
      setSelectedUnitKey(null);
      setSelectedStudentKey(null);
    } else if (level === 'school') {
      setSelectedCourseKey(null);
      setSelectedModuleKey(null);
      setSelectedUnitKey(null);
      setSelectedStudentKey(null);
    } else if (level === 'course') {
      setSelectedModuleKey(null);
      setSelectedUnitKey(null);
      setSelectedStudentKey(null);
    } else if (level === 'module') {
      setSelectedUnitKey(null);
      setSelectedStudentKey(null);
    } else if (level === 'unit') {
      setSelectedStudentKey(null);
    }
  };

  const getStatusStyle = (status) => {
    switch (status) {
      case 'SUBMITTED': return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'EVALUATED': return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'DRAFT': return 'bg-slate-100 text-slate-500 border-slate-200';
      case 'REDO': return 'bg-red-50 text-red-700 border-red-200';
      default: return 'bg-slate-50 text-slate-500 border-slate-200';
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'SUBMITTED': return <Clock size={12} />;
      case 'EVALUATED': return <CheckCircle2 size={12} />;
      case 'DRAFT': return <FileText size={12} />;
      case 'REDO': return <AlertCircle size={12} />;
      default: return null;
    }
  };

  const StatusPills = ({ items }) => {
    const c = countStatus(items);
    return (
      <div className="flex flex-wrap items-center gap-1.5 pt-2">
        {c.evaluated > 0 && (
          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-black">
            {c.evaluated} Evaluated
          </span>
        )}
        {c.submitted > 0 && (
          <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-black">
            {c.submitted} Submitted
          </span>
        )}
        {c.redo > 0 && (
          <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 text-[10px] font-black">
            {c.redo} Redo
          </span>
        )}
      </div>
    );
  };

  if (loading) return (
    <div className="flex items-center justify-center h-[60vh]">
      <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-[#0000FE]"></div>
    </div>
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20">
      {/* Hero Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-[#0b1548] to-[#0000FE] rounded-[28px] p-6 sm:p-8 text-white shadow-xl shadow-blue-900/10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-white/10 border border-white/15 rounded-full text-[10px] font-black uppercase tracking-widest text-blue-200 mb-2">
            <ShieldCheck size={12} /> Portfolio Registry &amp; Verification
          </span>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Institutional Portfolios</h1>
          <p className="text-blue-100/80 font-medium text-sm mt-1">
            Drill down by School, Course, Module, Unit, and Student (CDACC / College Reg No).
          </p>
        </div>

        <div className="flex items-center bg-white/10 backdrop-blur-sm p-1.5 rounded-2xl border border-white/15 shrink-0 self-start lg:self-auto">
          <button
            onClick={() => setViewMode('hierarchy')}
            className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all ${
              viewMode === 'hierarchy' ? 'bg-white text-[#0000FE] shadow-md' : 'text-white/80 hover:text-white'
            }`}
          >
            <LayoutGrid size={14} />
            Hierarchy
          </button>
          <button
            onClick={() => setViewMode('table')}
            className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all ${
              viewMode === 'table' ? 'bg-white text-[#0000FE] shadow-md' : 'text-white/80 hover:text-white'
            }`}
          >
            <List size={14} />
            All ({filteredPortfolios.length})
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          onClick={() => setStatusFilter('')}
          className={`text-left bg-white rounded-2xl p-5 border transition-all flex items-center gap-4 ${statusFilter === '' ? 'border-blue-300 ring-2 ring-blue-500/10 shadow-sm' : 'border-slate-100 hover:border-blue-200'}`}
        >
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#0000FE] flex items-center justify-center shrink-0">
            <FileText size={22} />
          </div>
          <div>
            <p className="text-2xl font-black text-slate-800 leading-none">{stats.total}</p>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mt-1">Total Portfolios</p>
          </div>
        </button>

        <button
          onClick={() => setStatusFilter(statusFilter === 'EVALUATED' ? '' : 'EVALUATED')}
          className={`text-left bg-white rounded-2xl p-5 border transition-all flex items-center gap-4 ${statusFilter === 'EVALUATED' ? 'border-emerald-300 ring-2 ring-emerald-500/10 shadow-sm' : 'border-slate-100 hover:border-emerald-200'}`}
        >
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 size={22} />
          </div>
          <div>
            <p className="text-2xl font-black text-slate-800 leading-none">{stats.evaluated}</p>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mt-1">Evaluated</p>
          </div>
        </button>

        <button
          onClick={() => setStatusFilter(statusFilter === 'SUBMITTED' ? '' : 'SUBMITTED')}
          className={`text-left bg-white rounded-2xl p-5 border transition-all flex items-center gap-4 ${statusFilter === 'SUBMITTED' ? 'border-blue-300 ring-2 ring-blue-500/10 shadow-sm' : 'border-slate-100 hover:border-blue-200'}`}
        >
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Clock size={22} />
          </div>
          <div>
            <p className="text-2xl font-black text-slate-800 leading-none">{stats.submitted}</p>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mt-1">Awaiting Review</p>
          </div>
        </button>

        <button
          onClick={() => setStatusFilter(statusFilter === 'REDO' ? '' : 'REDO')}
          className={`text-left bg-white rounded-2xl p-5 border transition-all flex items-center gap-4 ${statusFilter === 'REDO' ? 'border-amber-300 ring-2 ring-amber-500/10 shadow-sm' : 'border-slate-100 hover:border-amber-200'}`}
        >
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <AlertCircle size={22} />
          </div>
          <div>
            <p className="text-2xl font-black text-slate-800 leading-none">{stats.attention}</p>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mt-1">Draft / Redo</p>
          </div>
        </button>
      </div>

      {/* Search & Status Filter Bar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
          <input
            type="text"
            placeholder="Search by CDACC reg no, reg no, student name, school, course, or unit..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200/70 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-bold text-xs text-slate-700"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-4 py-2.5 bg-slate-50 border border-slate-200/70 rounded-xl focus:outline-none font-bold text-xs text-slate-600"
        >
          <option value="">All Statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="EVALUATED">Evaluated</option>
          <option value="REDO">Needs Redo</option>
        </select>
      </div>

      {viewMode === 'hierarchy' ? (
        <div className="space-y-5">
          {/* Interactive Breadcrumb */}
          <div className="bg-white rounded-2xl px-4 py-3 border border-slate-200/70 shadow-xs flex flex-wrap items-center gap-1.5 text-xs font-bold">
            <button
              onClick={() => resetToLevel('root')}
              className={`px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 ${!activeSchool ? 'bg-[#0000FE] text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              <SchoolIcon size={13} />
              All Schools
            </button>
            {activeSchool && (
              <>
                <ChevronRight size={14} className="text-slate-300" />
                <button
                  onClick={() => resetToLevel('school')}
                  className={`px-3 py-1.5 rounded-xl transition-all ${!activeCourse ? 'bg-[#0000FE] text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                  {activeSchool.name}
                </button>
              </>
            )}
            {activeCourse && (
              <>
                <ChevronRight size={14} className="text-slate-300" />
                <button
                  onClick={() => resetToLevel('course')}
                  className={`px-3 py-1.5 rounded-xl transition-all ${!activeModule ? 'bg-[#0000FE] text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                  {activeCourse.name}
                </button>
              </>
            )}
            {activeModule && (
              <>
                <ChevronRight size={14} className="text-slate-300" />
                <button
                  onClick={() => resetToLevel('module')}
                  className={`px-3 py-1.5 rounded-xl transition-all ${!activeUnit ? 'bg-[#0000FE] text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                  {activeModule.name}
                </button>
              </>
            )}
            {activeUnit && (
              <>
                <ChevronRight size={14} className="text-slate-300" />
                <button
                  onClick={() => resetToLevel('unit')}
                  className={`px-3 py-1.5 rounded-xl transition-all ${!activeStudent ? 'bg-[#0000FE] text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                  {activeUnit.name}
                </button>
              </>
            )}
            {activeStudent && (
              <>
                <ChevronRight size={14} className="text-slate-300" />
                <span className="px-3 py-1.5 rounded-xl bg-[#0000FE] text-white shadow-sm">
                  {activeStudent.name} ({activeStudent.primaryId})
                </span>
              </>
            )}
          </div>

          {/* Level 1: Schools */}
          {!activeSchool && (
            Object.values(hierarchy).length === 0 ? (
              <div className="bg-white rounded-[28px] p-16 text-center border border-slate-100 text-slate-400 font-bold text-sm">
                No portfolios found matching your filters.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {Object.values(hierarchy).map((sch) => (
                  <button
                    key={sch.key}
                    onClick={() => setSelectedSchoolKey(sch.key)}
                    className="text-left bg-white hover:border-blue-300 border border-slate-200/80 rounded-[24px] p-6 shadow-xs hover:shadow-lg hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-4 group relative overflow-hidden"
                  >
                    <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#0000FE] to-indigo-500 opacity-80 group-hover:opacity-100" />
                    <div className="flex items-start justify-between gap-3 pt-1">
                      <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#0000FE] flex items-center justify-center group-hover:bg-[#0000FE] group-hover:text-white transition-all">
                        <SchoolIcon size={22} />
                      </div>
                      <span className="px-2.5 py-1 bg-slate-100 text-slate-600 rounded-full text-[10px] font-black uppercase">
                        {Object.keys(sch.courses).length} Courses
                      </span>
                    </div>
                    <div>
                      <h3 className="text-lg font-black text-slate-800">{sch.name}</h3>
                      <p className="text-xs font-bold text-slate-400 mt-1">
                        {sch.studentSet.size} Students &bull; {sch.items.length} Portfolios
                      </p>
                      <StatusPills items={sch.items} />
                    </div>
                  </button>
                ))}
              </div>
            )
          )}

          {/* Level 2: Courses in School */}
          {activeSchool && !activeCourse && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {Object.values(activeSchool.courses).map((crs) => (
                <button
                  key={crs.key}
                  onClick={() => setSelectedCourseKey(crs.key)}
                  className="text-left bg-white hover:border-indigo-300 border border-slate-200/80 rounded-[24px] p-6 shadow-xs hover:shadow-lg hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-4 group relative overflow-hidden"
                >
                  <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-indigo-600 to-purple-500 opacity-80 group-hover:opacity-100" />
                  <div className="flex items-start justify-between gap-3 pt-1">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:bg-indigo-600 group-hover:text-white transition-all">
                      <GraduationCap size={22} />
                    </div>
                    <span className="px-2.5 py-1 bg-indigo-50 text-indigo-700 rounded-full text-[10px] font-black uppercase">
                      {Object.keys(crs.modules).length} Modules
                    </span>
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-slate-800">{crs.name}</h3>
                    <p className="text-xs font-bold text-slate-400 mt-1">
                      {crs.studentSet.size} Students &bull; {crs.items.length} Portfolios
                    </p>
                    <StatusPills items={crs.items} />
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Level 3: Modules in Course */}
          {activeCourse && !activeModule && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {Object.values(activeCourse.modules).map((mod) => (
                <button
                  key={mod.key}
                  onClick={() => setSelectedModuleKey(mod.key)}
                  className="text-left bg-white hover:border-emerald-300 border border-slate-200/80 rounded-[24px] p-6 shadow-xs hover:shadow-lg hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-4 group relative overflow-hidden"
                >
                  <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-500 opacity-80 group-hover:opacity-100" />
                  <div className="flex items-start justify-between gap-3 pt-1">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-all">
                      <Layers size={22} />
                    </div>
                    <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-full text-[10px] font-black uppercase">
                      {Object.keys(mod.units).length} Units
                    </span>
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-slate-800">{mod.name}</h3>
                    <p className="text-xs font-bold text-slate-400 mt-1">
                      {mod.studentSet.size} Students &bull; {mod.items.length} Portfolios
                    </p>
                    <StatusPills items={mod.items} />
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Level 4: Units in Module */}
          {activeModule && !activeUnit && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {Object.values(activeModule.units).map((un) => (
                <button
                  key={un.key}
                  onClick={() => setSelectedUnitKey(un.key)}
                  className="text-left bg-white hover:border-amber-300 border border-slate-200/80 rounded-[24px] p-6 shadow-xs hover:shadow-lg hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-4 group relative overflow-hidden"
                >
                  <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500 to-orange-500 opacity-80 group-hover:opacity-100" />
                  <div className="flex items-start justify-between gap-3 pt-1">
                    <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center group-hover:bg-amber-600 group-hover:text-white transition-all">
                      <BookOpen size={22} />
                    </div>
                    <span className="px-2.5 py-1 bg-amber-50 text-amber-700 rounded-full text-[10px] font-black uppercase">
                      {Object.keys(un.students).length} Students
                    </span>
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-800">{un.name}</h3>
                    <p className="text-xs font-bold text-slate-400 mt-1">
                      {un.items.length} Portfolios
                    </p>
                    <StatusPills items={un.items} />
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Level 5: Students in Unit */}
          {activeUnit && !activeStudent && (
            <div className="bg-white rounded-[28px] border border-slate-200/80 shadow-sm overflow-hidden">
              <div className="p-5 sm:p-6 bg-slate-50/70 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-black text-slate-800">{activeUnit.name}</h3>
                  <p className="text-xs font-bold text-slate-400">{Object.keys(activeUnit.students).length} Students with Portfolios</p>
                </div>
                <button
                  onClick={() => resetToLevel('module')}
                  className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 rounded-xl text-xs font-black flex items-center gap-1.5"
                >
                  <ArrowLeft size={13} /> Back to Units
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {Object.values(activeUnit.students).map((st) => (
                  <button
                    key={st.key}
                    onClick={() => setSelectedStudentKey(st.key)}
                    className="w-full text-left p-5 hover:bg-blue-50/40 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-sm">
                        {getInitials(st.name)}
                      </div>
                      <div>
                        <p className="font-black text-slate-800 text-sm">{st.name}</p>
                        <div className="flex items-center gap-2 flex-wrap mt-1">
                          {st.isCdacc ? (
                            <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[10px] font-black font-mono">
                              CDACC: {st.primaryId}
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 bg-slate-100 text-slate-600 rounded-full text-[10px] font-black font-mono">
                              REG: {st.primaryId}
                            </span>
                          )}
                          {st.isCdacc && st.secondaryId && (
                            <span className="text-[10px] font-bold text-slate-400 font-mono">
                              College Reg: {st.secondaryId}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusPills items={st.portfolios} />
                      <span className="px-3 py-1 bg-blue-50 text-[#0000FE] rounded-full text-xs font-black">
                        {st.portfolios.length} Portfolio{st.portfolios.length !== 1 ? 's' : ''}
                      </span>
                      <ChevronRight size={18} className="text-slate-300" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Level 6: Student's Portfolios in Unit */}
          {activeStudent && (
            <div className="bg-white rounded-[28px] border border-slate-200/80 shadow-sm overflow-hidden">
              <div className="p-6 bg-slate-50/70 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-black text-sm flex items-center justify-center shrink-0">
                    {getInitials(activeStudent.name)}
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-slate-800">{activeStudent.name}</h3>
                    <div className="flex items-center gap-2 flex-wrap mt-0.5">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black font-mono ${activeStudent.isCdacc ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600'}`}>
                        {activeStudent.isCdacc ? `CDACC: ${activeStudent.primaryId}` : `REG: ${activeStudent.primaryId}`}
                      </span>
                      <span className="text-xs font-bold text-slate-400">{activeUnit.name}</span>
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => resetToLevel('unit')}
                  className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 rounded-xl text-xs font-black flex items-center gap-1.5"
                >
                  <ArrowLeft size={14} /> Back to Students
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {activeStudent.portfolios.map((p) => (
                  <div key={p.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors">
                    <div>
                      <p className="font-black text-slate-800 text-sm">{p.title}</p>
                      <p className="text-xs font-bold text-slate-400 mt-0.5">
                        {p.element_display || 'General'} &bull; {p.evidence_count} Evidence item(s) &bull; Updated {new Date(p.updated_at).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${getStatusStyle(p.status)}`}>
                        {getStatusIcon(p.status)}
                        {p.status}
                      </span>
                      <Link
                        to={`/portfolios/${p.id}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0000FE] hover:bg-blue-700 text-white rounded-xl text-xs font-black shadow-xs transition-all"
                      >
                        <Eye size={14} /> View
                      </Link>
                      <button
                        onClick={() => handleDownload(p.id, activeStudent.primaryId)}
                        className="p-2 bg-slate-100 text-slate-600 hover:bg-emerald-600 hover:text-white rounded-xl transition-all"
                        title="Download PDF"
                      >
                        <Download size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Flat Table View */
        <div className="bg-white rounded-[28px] shadow-sm border border-slate-200/80 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-black uppercase tracking-widest text-slate-400">
                  <th className="px-6 py-4">Student (CDACC / Reg)</th>
                  <th className="px-6 py-4">School / Course / Module</th>
                  <th className="px-6 py-4">Unit &amp; Portfolio</th>
                  <th className="px-6 py-4 text-center">Status</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filteredPortfolios.map((p) => {
                  const ident = getStudentIdentifier(p);
                  return (
                    <tr key={p.id} className="hover:bg-blue-50/20 transition-all">
                      <td className="px-6 py-4">
                        <p className="font-black text-slate-800 text-sm">{p.learner_display}</p>
                        {ident.isCdacc ? (
                          <span className="inline-block mt-0.5 px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[10px] font-black font-mono">
                            CDACC: {ident.primary}
                          </span>
                        ) : (
                          <p className="text-[10px] font-bold text-slate-400 uppercase font-mono">{ident.primary}</p>
                        )}
                      </td>
                      <td className="px-6 py-4 text-xs">
                        <p className="font-bold text-slate-700">{p.school_name}</p>
                        <p className="text-slate-500">{p.course_name} &bull; {p.semester_name}</p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-bold text-slate-700 text-xs">{p.unit_display}</p>
                        <p className="text-[10px] font-medium text-slate-400">{p.title} ({p.evidence_count} evidence)</p>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${getStatusStyle(p.status)}`}>
                          {getStatusIcon(p.status)}
                          {p.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right flex items-center justify-end gap-2">
                        <Link
                          to={`/portfolios/${p.id}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0000FE] text-white font-black text-xs rounded-xl hover:bg-blue-700 transition-all shadow-xs"
                        >
                          <Eye size={14} /> View
                        </Link>
                        <button
                          onClick={() => handleDownload(p.id, ident.primary)}
                          className="p-2 bg-slate-100 text-slate-600 rounded-xl hover:bg-emerald-600 hover:text-white transition-all"
                          title="Download PDF"
                        >
                          <Download size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {filteredPortfolios.length === 0 && (
              <div className="p-20 text-center space-y-3">
                <GraduationCap size={40} className="text-slate-200 mx-auto" />
                <p className="text-slate-400 font-bold">No portfolios found matching your filters.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPortfolioList;
