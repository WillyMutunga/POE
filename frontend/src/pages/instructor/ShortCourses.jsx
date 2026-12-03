import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api';
import { BookOpen, Users, Plus, Trash2, FileText, Search, CheckCircle2, UserPlus, Award } from 'lucide-react';
import Modal from '../../components/Modal';

const ShortCourses = () => {
  const [courses, setCourses] = useState([]);
  const [allStudents, setAllStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [enrollCourse, setEnrollCourse] = useState(null);
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchShortCourses = async () => {
    setLoading(true);
    try {
      const [scRes, usersRes] = await Promise.all([
        api.get('/academic/short-courses/'),
        api.get('/users/list-all/')
      ]);
      setCourses(scRes.data || []);
      setAllStudents((usersRes.data || []).filter(u => u.role === 'STUDENT'));
    } catch (err) {
      console.error('Error loading short courses:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchShortCourses();
  }, []);

  const handleEnrollSubmit = async () => {
    if (!enrollCourse || selectedStudentIds.length === 0) return;
    setSaving(true);
    try {
      await api.post(`/academic/short-courses/${enrollCourse.id}/enroll/`, {
        student_ids: selectedStudentIds
      });
      setEnrollCourse(null);
      setSelectedStudentIds([]);
      setStudentSearch('');
      fetchShortCourses();
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to enroll students.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveStudent = async (courseId, studentId, name) => {
    if (!window.confirm(`Remove ${name} from this short course?`)) return;
    try {
      await api.post(`/academic/short-courses/${courseId}/remove-student/`, {
        student_id: studentId
      });
      fetchShortCourses();
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to remove student.');
    }
  };

  const [issuingCertCourseId, setIssuingCertCourseId] = useState(null);

  const handleIssueCertificates = async (course) => {
    if (!window.confirm(`Issue completion certificates for all enrolled students in "${course.name}"?`)) return;
    setIssuingCertCourseId(course.id);
    try {
      const res = await api.post(`/academic/short-courses/${course.id}/issue-certificates/`);
      alert(`Issued ${res.data?.issued_count ?? 0} new certificate(s) (out of ${res.data?.total_students ?? 0} enrolled student(s)). View them in Certificates.`);
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to issue certificates.');
    } finally {
      setIssuingCertCourseId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-[#0000FE]"></div>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-20 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-slate-800 tracking-tight">Short Courses</h1>
          <p className="text-slate-500 font-medium">Manage enrolled students and create online exams for your assigned short courses.</p>
        </div>
        <Link
          to="/instructor/online-exams"
          className="px-5 py-3 bg-[#0000FE] text-white font-black text-xs uppercase tracking-wider rounded-2xl shadow-lg hover:bg-blue-700 transition-all flex items-center gap-2 self-start"
        >
          <FileText size={18} />
          Manage Online Exams
        </Link>
      </div>

      {courses.length === 0 ? (
        <div className="bg-white rounded-[32px] p-16 text-center border border-slate-100 shadow-sm">
          <BookOpen className="mx-auto text-slate-200 mb-4" size={56} />
          <h3 className="text-xl font-bold text-slate-800">No Short Courses Assigned</h3>
          <p className="text-slate-400 mt-2 max-w-md mx-auto">
            An administrator can create a Short Course in Academic Structure and assign you as its supervisor.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {courses.map(course => (
            <div key={course.id} className="bg-white rounded-[32px] border border-slate-100 shadow-sm p-8 space-y-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="px-3 py-1 bg-blue-50 text-[#0000FE] rounded-full text-[10px] font-black uppercase tracking-widest border border-blue-100">
                    Short Course
                  </span>
                  <h2 className="text-2xl font-black text-slate-800 mt-2">{course.name}</h2>
                  <p className="text-xs font-bold text-slate-400 mt-1">
                    School: {course.school_name || 'General'} • Supervisor: <span className="text-slate-700">{course.instructor_name}</span>
                  </p>
                </div>
                <span className="px-3 py-1.5 bg-slate-100 text-slate-600 rounded-xl text-xs font-black shrink-0">
                  {course.student_count || 0} Students
                </span>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setEnrollCourse(course);
                    setSelectedStudentIds([]);
                    setStudentSearch('');
                  }}
                  className="px-4 py-2.5 bg-blue-50 text-[#0000FE] hover:bg-[#0000FE] hover:text-white font-black text-xs rounded-xl transition-all flex items-center gap-2 cursor-pointer"
                >
                  <UserPlus size={16} />
                  Enroll Students
                </button>
                <Link
                  to={`/instructor/online-exams?course=${course.id}`}
                  className="px-4 py-2.5 bg-emerald-50 text-emerald-700 border border-emerald-100 hover:bg-emerald-600 hover:text-white font-black text-xs rounded-xl transition-all flex items-center gap-2"
                >
                  <Plus size={16} />
                  Create / Manage Exams
                </Link>
                <button
                  type="button"
                  disabled={issuingCertCourseId === course.id}
                  onClick={() => handleIssueCertificates(course)}
                  className="px-4 py-2.5 bg-purple-50 text-purple-700 border border-purple-100 hover:bg-purple-600 hover:text-white font-black text-xs rounded-xl transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Award size={16} />
                  {issuingCertCourseId === course.id ? 'Issuing...' : 'Issue Certificates'}
                </button>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-4">
                <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                  <Users size={13} /> Enrolled Students
                </h3>
                {!course.students_detail || course.students_detail.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-2">No students enrolled in this short course yet.</p>
                ) : (
                  <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
                    {course.students_detail.map(st => (
                      <div key={st.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-800 truncate">{st.full_name}</p>
                          <p className="text-[10px] text-slate-400 font-bold">{st.registration_number || st.username}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveStudent(course.id, st.id, st.full_name)}
                          className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all cursor-pointer"
                          title="Remove from short course"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={!!enrollCourse}
        onClose={() => setEnrollCourse(null)}
        title={`Enroll Students: ${enrollCourse?.name || ''}`}
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              placeholder="Search student by name or reg no..."
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-[#0000FE]/20"
            />
          </div>
          <div className="max-h-72 overflow-y-auto space-y-2 border border-slate-100 rounded-2xl p-3 bg-slate-50/50">
            {allStudents
              .filter(st => {
                const enrolledIds = (enrollCourse?.students_detail || []).map(x => x.id);
                if (enrolledIds.includes(st.id)) return false;
                const q = studentSearch.toLowerCase();
                return !q || (st.full_name || '').toLowerCase().includes(q) || (st.registration_number || '').toLowerCase().includes(q) || (st.username || '').toLowerCase().includes(q);
              })
              .map(st => {
                const checked = selectedStudentIds.includes(st.id);
                return (
                  <label key={st.id} className="flex items-center gap-3 p-2.5 bg-white rounded-xl border border-slate-100 cursor-pointer hover:border-blue-200">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => setSelectedStudentIds(prev => checked ? prev.filter(id => id !== st.id) : [...prev, st.id])}
                      className="rounded border-slate-300 text-[#0000FE]"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 truncate">{st.full_name || st.username}</p>
                      <p className="text-[10px] text-slate-400 font-bold">{st.registration_number || st.username}</p>
                    </div>
                  </label>
                );
              })}
          </div>
          <button
            type="button"
            disabled={saving || selectedStudentIds.length === 0}
            onClick={handleEnrollSubmit}
            className="w-full py-4 bg-[#0000FE] text-white font-black rounded-2xl shadow-lg hover:bg-blue-700 disabled:opacity-50 transition-all text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <CheckCircle2 size={18} />
            {saving ? 'Enrolling...' : `Enroll Selected (${selectedStudentIds.length})`}
          </button>
        </div>
      </Modal>
    </div>
  );
};

export default ShortCourses;
