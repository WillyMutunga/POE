import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../api';
import { User, Users, Plus, Search, Filter, MoreVertical, ShieldCheck, Eye, EyeOff, RefreshCw, Key, Trash2, Download, FileText, ChevronRight, ChevronDown, CheckCircle, BookOpen, X } from 'lucide-react';

const UserManagement = () => {
  const [users, setUsers] = useState([]);
  const [units, setUnits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingUser, setEditingUser] = useState(null);
  const [isAdding, setIsAdding] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [schools, setSchools] = useState([]);
  const [courses, setCourses] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [toast, setToast] = useState(null); // { message, type, username }
  const [studentRegistrations, setStudentRegistrations] = useState([]);
  const [loadingRegistrations, setLoadingRegistrations] = useState(false);
  const [showAddUnit, setShowAddUnit] = useState(false);
  const [addUnitId, setAddUnitId] = useState('');
  const [selectedBatchUnits, setSelectedBatchUnits] = useState([]);
  const [isBatchRegistering, setIsBatchRegistering] = useState(false);
  const [registerOnSave, setRegisterOnSave] = useState(true);
  const [replaceExisting, setReplaceExisting] = useState(true);
  const [addingSemesterId, setAddingSemesterId] = useState('');
  const [isAddingUnit, setIsAddingUnit] = useState(false);

  const [selectedTranscriptStudent, setSelectedTranscriptStudent] = useState(null);
  const [viewingUnitsStudent, setViewingUnitsStudent] = useState(null);

  // Bulk Assign Units to Multiple Students states
  const [showBulkAssignModal, setShowBulkAssignModal] = useState(false);
  const [bulkStudentIds, setBulkStudentIds] = useState([]);
  const [bulkUnitIds, setBulkUnitIds] = useState([]);
  const [bulkStudentSearch, setBulkStudentSearch] = useState('');
  const [bulkUnitSearch, setBulkUnitSearch] = useState('');
  const [bulkReplaceExisting, setBulkReplaceExisting] = useState(false);
  const [isBulkAssigning, setIsBulkAssigning] = useState(false);
  const [selectedTranscriptSemesterId, setSelectedTranscriptSemesterId] = useState('');
  const [transcriptPdfUrl, setTranscriptPdfUrl] = useState(null);
  const [loadingTranscriptPdf, setLoadingTranscriptPdf] = useState(false);
  const [transcriptError, setTranscriptError] = useState(null);

  const showToast = (message, type = 'success', username = '') => {
    setToast({ message, type, username });
    setTimeout(() => {
      setToast(null);
    }, 8000);
  };

  const [newUser, setNewUser] = useState({
    username: '',
    email: '',
    password: '',
    registration_number: '',
    cdacc_registration_number: '',
    role: 'STUDENT',
    assigned_units: [],
    assigned_courses: [],
    course: '',
    semester: '',
    intake: 'JANUARY',
    first_name: '',
    last_name: ''
  });

  const [filterCourse, setFilterCourse] = useState('');
  const [filterSchool, setFilterSchool] = useState('');
  const [listSchoolFilter, setListSchoolFilter] = useState('');
  const [listCourseFilter, setListCourseFilter] = useState('');
  const [listIntakeFilter, setListIntakeFilter] = useState('');
  const [expandedSemesters, setExpandedSemesters] = useState({}); // { semesterId: true }

  const fetchUsers = async () => {
    try {
      const response = await api.get('/users/list-all/');
      setUsers(response.data);
    } catch (error) {
      console.error('Error fetching users:', error);
    }
  };

  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const selectedCourseObj = courses.find(c => (c.id || '').toString() === (newUser.course || '').toString());
  const isLevel5Or6 = selectedCourseObj?.level === 'LEVEL_5' || selectedCourseObj?.level === 'LEVEL_6';

  const editingUserCourseObj = courses.find(c => (c.id || '').toString() === (editingUser?.course || '').toString());
  const editingUserIsLevel5Or6 = editingUserCourseObj?.level === 'LEVEL_5' || editingUserCourseObj?.level === 'LEVEL_6';

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roleParam = params.get('role');
    if (roleParam) setRoleFilter(roleParam);
    const searchParam = params.get('search');
    if (searchParam) setSearchTerm(searchParam);
  }, [window.location.search]);

  const filteredUsers = users.filter(u => {
    const username = u.username?.toLowerCase() || '';
    const email = u.email?.toLowerCase() || '';
    const regNo = u.registration_number?.toLowerCase() || '';
    const search = searchTerm.toLowerCase();

    const matchesSearch = username.includes(search) || email.includes(search) || regNo.includes(search);
    const matchesRole = roleFilter === '' || u.role === roleFilter;
    const userSchoolId = (u.school ?? u.school_id ?? '')?.toString();
    const matchesSchool = listSchoolFilter === '' || (userSchoolId === listSchoolFilter.toString());
    const userCourseId = (u.course ?? u.course_id ?? '')?.toString();
    const matchesCourse = listCourseFilter === '' || (userCourseId === listCourseFilter.toString());
    const matchesIntake = listIntakeFilter === '' || u.intake === listIntakeFilter;
    
    return matchesSearch && matchesRole && matchesSchool && matchesCourse && matchesIntake;
  });

  const fetchUnits = async () => {
    try {
      const response = await api.get('/academic/units/');
      setUnits(response.data);
    } catch (error) {
      console.error('Error fetching units:', error);
    }
  };

  const fetchAcademicData = async () => {
    try {
      const schoolsRes = await api.get('/academic/schools/');
      setSchools(schoolsRes.data);
    } catch (error) {
      console.error('Error fetching schools:', error);
    }

    try {
      const coursesRes = await api.get('/academic/courses/');
      setCourses(coursesRes.data);
    } catch (error) {
      console.error('Error fetching courses:', error);
    }

    try {
      const semRes = await api.get('/academic/semesters/');
      setSemesters(semRes.data);
    } catch (error) {
      console.error('Error fetching semesters:', error);
    }
  };

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      await Promise.all([fetchUsers(), fetchUnits(), fetchAcademicData()]);
      setLoading(false);
    };
    init();
  }, []);

  useEffect(() => {
    if (editingUser && editingUser.role === 'STUDENT') {
      const fetchStudentRegistrations = async () => {
        setLoadingRegistrations(true);
        try {
          const response = await api.get(`/academic/registrations/?student=${editingUser.id}`);
          setStudentRegistrations(response.data);
        } catch (error) {
          console.error('Error fetching registrations:', error);
        } finally {
          setLoadingRegistrations(false);
        }
      };
      fetchStudentRegistrations();
    } else {
      setStudentRegistrations([]);
    }
  }, [editingUser]);

  useEffect(() => {
    if (editingUser && editingUser.role === 'STUDENT' && editingUser.course && editingUser.semester) {
      const courseSemesterUnits = units.filter(u => 
        u.course?.toString() === editingUser.course?.toString() &&
        u.semester?.toString() === editingUser.semester?.toString()
      );
      setSelectedBatchUnits(courseSemesterUnits.map(u => u.id));

      const originalUser = users.find(u => u.id === editingUser.id);
      const hasChanged = originalUser && (
        originalUser.course?.toString() !== editingUser.course?.toString() ||
        originalUser.semester?.toString() !== editingUser.semester?.toString()
      );
      setRegisterOnSave(!!hasChanged);
    } else {
      setSelectedBatchUnits([]);
      setRegisterOnSave(false);
    }
  }, [editingUser?.course, editingUser?.semester, units, users, editingUser?.id]);

  const handleToggleRegistration = async (reg) => {
    const isApproved = reg.status === 'APPROVED';
    const action = isApproved ? 'reject' : 'approve';
    const confirmMsg = isApproved 
      ? `Are you sure you want to deactivate this student's registration for ${reg.unit_code}? This will hide the unit on their student and instructor interfaces.`
      : `Are you sure you want to activate this student's registration for ${reg.unit_code}?`;

    if (window.confirm(confirmMsg)) {
      try {
        await api.post(`/academic/registrations/${reg.id}/${action}/`);
        // Refresh registrations
        const response = await api.get(`/academic/registrations/?student=${editingUser.id}`);
        setStudentRegistrations(response.data);
      } catch (error) {
        console.error('Error toggling registration status:', error);
        alert(error.response?.data?.error || 'Failed to update registration status.');
      }
    }
  };

  const handleDirectAssign = async () => {
    if (!addUnitId) return;
    setIsAddingUnit(true);
    try {
      await api.post('/academic/registrations/direct_assign/', {
        student_id: editingUser.id,
        unit_ids: [parseInt(addUnitId)],
        semester_id: addingSemesterId ? parseInt(addingSemesterId) : undefined
      });
      // Refresh registrations
      const response = await api.get(`/academic/registrations/?student=${editingUser.id}`);
      setStudentRegistrations(response.data);
      setAddUnitId('');
      setAddingSemesterId('');
      setShowAddUnit(false);
      showToast('Unit registered successfully!', 'success');
    } catch (error) {
      console.error('Error assigning unit:', error);
      alert(error.response?.data?.error || 'Failed to register unit.');
    } finally {
      setIsAddingUnit(false);
    }
  };

  const handleBatchRegister = async () => {
    if (selectedBatchUnits.length === 0) {
      alert('Please select at least one unit to register.');
      return;
    }
    setIsBatchRegistering(true);
    try {
      await api.post('/academic/registrations/direct_assign/', {
        student_id: editingUser.id,
        unit_ids: selectedBatchUnits.map(id => parseInt(id)),
        semester_id: editingUser.semester ? parseInt(editingUser.semester) : undefined,
        replace_existing: replaceExisting
      });
      const response = await api.get(`/academic/registrations/?student=${editingUser.id}`);
      setStudentRegistrations(response.data);
      fetchData();
      showToast(`Registered student for ${selectedBatchUnits.length} units successfully!`, 'success');
    } catch (error) {
      console.error('Error batch registering units:', error);
      alert(error.response?.data?.error || 'Failed to batch register.');
    } finally {
      setIsBatchRegistering(false);
    }
  };

  const handleBulkAssignUnitsToStudents = async () => {
    if (bulkStudentIds.length === 0 || bulkUnitIds.length === 0) {
      alert('Please select at least one student and one unit.');
      return;
    }
    setIsBulkAssigning(true);
    try {
      await api.post('/academic/registrations/bulk_assign_students/', {
        student_ids: bulkStudentIds,
        unit_ids: bulkUnitIds,
        replace_existing: bulkReplaceExisting
      });
      await fetchData();
      setShowBulkAssignModal(false);
      setBulkStudentIds([]);
      setBulkUnitIds([]);
      showToast(`Assigned ${bulkUnitIds.length} unit(s) to ${bulkStudentIds.length} student(s)!`, 'success');
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to bulk assign units.');
    } finally {
      setIsBulkAssigning(false);
    }
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    const userData = { ...newUser };
    
    if (userData.role === 'STUDENT') {
      // For students, the username is replaced by the registration number if present,
      // otherwise it uses a combination of first and last names,
      // and if those are also missing, it falls back to a random student ID.
      const fName = userData.first_name ? userData.first_name.trim().toLowerCase().replace(/\s+/g, '') : '';
      const lName = userData.last_name ? userData.last_name.trim().toLowerCase().replace(/\s+/g, '') : '';
      
      if (userData.registration_number) {
        userData.username = userData.registration_number.trim().toUpperCase();
      } else if (fName || lName) {
        userData.username = fName && lName ? `${fName}.${lName}` : (fName || lName);
      } else {
        userData.username = `student.${Math.floor(1000 + Math.random() * 9000)}`;
      }
      userData.password = userData.registration_number || userData.username;
    } else {
      // For all other roles, the username is the full name (firstname.lastname)
      const fName = userData.first_name ? userData.first_name.trim().toLowerCase().replace(/\s+/g, '') : '';
      const lName = userData.last_name ? userData.last_name.trim().toLowerCase().replace(/\s+/g, '') : '';
      userData.username = `${fName}.${lName}`;
    }

    try {
      const response = await api.post('/users/create/', userData);
      setIsAdding(false);
      setNewUser({
        username: '',
        email: '',
        password: '',
        registration_number: '',
        cdacc_registration_number: '',
        role: 'STUDENT',
        assigned_units: [],
        assigned_courses: [],
        course: '',
        semester: '',
        intake: 'JANUARY',
        first_name: '',
        last_name: ''
      });
      fetchUsers();
      showToast(`Account created successfully!`, 'success', response.data.username);
    } catch (error) {
      if (error.response?.data) {
        const errors = error.response.data;
        const messages = [];
        if (typeof errors === 'object' && errors !== null) {
          for (const [key, value] of Object.entries(errors)) {
            const fieldName = key.charAt(0).toUpperCase() + key.slice(1).replace('_', ' ');
            const fieldError = Array.isArray(value) ? value.join(' ') : value;
            messages.push(`${fieldName}: ${fieldError}`);
          }
          alert(`Failed to create user:\n${messages.join('\n')}`);
        } else {
          alert(`Failed to create user: ${error.response.statusText || 'Internal Server Error (500)'}`);
        }
      } else {
        alert('Failed to create user. Please check if username/email already exists.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await api.patch(`/users/update/${editingUser.id}/`, {
        registration_number: editingUser.registration_number,
        cdacc_registration_number: editingUser.cdacc_registration_number,
        role: editingUser.role,
        course: editingUser.course,
        semester: editingUser.semester,
        intake: editingUser.intake,
        assigned_units: editingUser.assigned_units,
        assigned_courses: editingUser.assigned_courses,
        password: editingUser.new_password // Only send if set
      });

      if (editingUser.role === 'STUDENT' && registerOnSave && selectedBatchUnits.length > 0) {
        await api.post('/academic/registrations/direct_assign/', {
          student_id: editingUser.id,
          unit_ids: selectedBatchUnits.map(id => parseInt(id)),
          semester_id: editingUser.semester ? parseInt(editingUser.semester) : undefined,
          replace_existing: replaceExisting
        });
      }

      setEditingUser(null);
      fetchUsers();
      showToast('User profile updated successfully!', 'success');
    } catch (error) {
      if (error.response?.data) {
        const errors = error.response.data;
        const messages = [];
        if (typeof errors === 'object' && errors !== null) {
          for (const [key, value] of Object.entries(errors)) {
            const fieldName = key.charAt(0).toUpperCase() + key.slice(1).replace('_', ' ');
            const fieldError = Array.isArray(value) ? value.join(' ') : value;
            messages.push(`${fieldName}: ${fieldError}`);
          }
          alert(`Failed to update user:\n${messages.join('\n')}`);
        } else {
          alert(`Failed to update user: ${error.response.statusText || 'Internal Server Error (500)'}`);
        }
      } else {
        alert('Failed to update user');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteUser = async (userId) => {
    if (window.confirm('Are you sure you want to delete this user? This action cannot be undone.')) {
      try {
        await api.delete(`/users/delete/${userId}/`);
        fetchUsers();
      } catch (error) {
        console.error('Error deleting user:', error);
        alert('Could not delete user. They might have existing records in the system.');
      }
    }
  };

  const handleResetToRegNo = async (user) => {
    const regNo = user.registration_number || user.username;
    if (!regNo) {
      alert("No registration number or username found for this student.");
      return;
    }
    
    if (window.confirm(`Are you sure you want to reset password for student ${user.full_name || user.username} to their registration number/username: "${regNo}"?`)) {
      try {
        await api.patch(`/users/update/${user.id}/`, {
          password: regNo
        });
        showToast(`Password for ${user.username} successfully reset to "${regNo}"!`, 'success');
      } catch (error) {
        console.error('Error resetting password:', error);
        alert(error.response?.data?.detail || 'Failed to reset password.');
      }
    }
  };

  const handleLoadTranscript = async () => {
    if (!selectedTranscriptSemesterId || !selectedTranscriptStudent) return;
    setLoadingTranscriptPdf(true);
    setTranscriptError(null);
    setTranscriptPdfUrl(null);
    try {
      const response = await api.get(
        `/academic/student-marks/provisional_results_pdf/?semester_id=${selectedTranscriptSemesterId}&student_id=${selectedTranscriptStudent.id}`,
        { responseType: 'blob' }
      );
      const file = new Blob([response.data], { type: 'application/pdf' });
      setTranscriptPdfUrl(URL.createObjectURL(file));
    } catch (err) {
      console.error('Error loading transcript:', err);
      if (err.response && err.response.data) {
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const parsed = JSON.parse(reader.result);
            setTranscriptError(parsed.error || 'No graded results found for this student in this semester.');
          } catch {
            setTranscriptError('No approved units registered or graded for this student in this semester.');
          }
        };
        reader.readAsText(err.response.data);
      } else {
        setTranscriptError('No approved units registered or graded for this student in this semester.');
      }
    } finally {
      setLoadingTranscriptPdf(false);
    }
  };

  const handleDownloadTranscript = () => {
    if (!transcriptPdfUrl || !selectedTranscriptStudent) return;
    const link = document.createElement('a');
    link.href = transcriptPdfUrl;
    const semName = semesters.find(s => s.id.toString() === selectedTranscriptSemesterId)?.name || 'Results';
    const studentName = selectedTranscriptStudent.registration_number || selectedTranscriptStudent.username;
    link.setAttribute('download', `ProvisionalResults_${studentName}_${semName.replace(/\s+/g, '_')}.pdf`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };
  
  const handleGlobalStudentDownload = async (format) => {
    try {
      const url = format === 'pdf' ? '/users/export-students-pdf/' : '/users/export-students/';
      const mimeType = format === 'pdf' ? 'application/pdf' : 'text/csv';
      const filename = format === 'pdf' ? 'all_students.pdf' : 'all_students.csv';

      const response = await api.get(url, { responseType: 'blob' });
      const blob = new Blob([response.data], { type: mimeType });
      const urlBlob = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = urlBlob;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      console.error('Download failed:', error);
    }
  };

  const handleDownloadInstructorsPDF = async () => {
    try {
      const response = await api.get('/users/export-instructors-pdf/', { responseType: 'blob' });
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const urlBlob = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = urlBlob;
      link.setAttribute('download', 'instructors_list.pdf');
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      console.error('Download failed:', error);
      alert('Failed to generate instructor report.');
    }
  };

  if (loading) return <div>Loading user records...</div>;

  const roleColors = {
    'ADMIN': 'text-purple-600 bg-purple-50',
    'STUDENT': 'text-blue-600 bg-blue-50',
    'INSTRUCTOR': 'text-emerald-600 bg-emerald-50',
    'MANAGER': 'text-red-600 bg-red-50',
  };

  return (
    <div className="space-y-8">
      {/* Add User Modal */}
      {isAdding && createPortal(
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] overflow-y-auto p-4 md:p-8 animate-in fade-in duration-200">
          <div className="min-h-full flex items-center justify-center py-8">
            <div className="bg-white rounded-[32px] w-full max-w-3xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom-8 duration-300 relative">
              <div className="p-8 border-b border-slate-50 flex justify-between items-center sticky top-0 bg-white z-10 shadow-sm">
                <div>
                  <h2 className="text-2xl font-black text-slate-800 tracking-tight">Create Account</h2>
                  <p className="text-slate-500 font-medium text-sm">Register a new student or instructor.</p>
                </div>
                <button onClick={() => setIsAdding(false)} className="text-slate-400 hover:text-slate-600 font-black">Close</button>
              </div>
              
              <form onSubmit={handleAdd} className="p-8 grid grid-cols-2 gap-6">
                <div className="space-y-2 animate-in slide-in-from-top-2 duration-200">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">First Name {newUser.role === 'STUDENT' ? '(Optional)' : ''}</label>
                  <input 
                    type="text"
                    required={newUser.role !== 'STUDENT'}
                    value={newUser.first_name}
                    onChange={(e) => setNewUser({...newUser, first_name: e.target.value})}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold"
                    placeholder="e.g. John"
                  />
                </div>

                <div className="space-y-2 animate-in slide-in-from-top-2 duration-200">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Last Name {newUser.role === 'STUDENT' ? '(Optional)' : ''}</label>
                  <input 
                    type="text"
                    required={newUser.role !== 'STUDENT'}
                    value={newUser.last_name}
                    onChange={(e) => setNewUser({...newUser, last_name: e.target.value})}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold"
                    placeholder="e.g. Doe"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Email Address {newUser.role === 'STUDENT' ? '(Optional)' : ''}</label>
                  <input 
                    type="email"
                    required={newUser.role !== 'STUDENT'}
                    value={newUser.email}
                    onChange={(e) => setNewUser({...newUser, email: e.target.value})}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold"
                    placeholder="john@example.com"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Initial Password</label>
                  <div className="relative">
                    <input 
                      type={showPassword ? "text" : "password"}
                      required={newUser.role !== 'STUDENT'}
                      disabled={newUser.role === 'STUDENT'}
                      value={newUser.role === 'STUDENT' ? (newUser.registration_number || newUser.username) : newUser.password}
                      onChange={(e) => setNewUser({...newUser, password: e.target.value})}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold disabled:bg-slate-100 disabled:text-slate-400"
                      placeholder={newUser.role === 'STUDENT' ? "Registration Number" : "••••••••"}
                    />
                    {newUser.role !== 'STUDENT' && (
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0000FE] transition-colors"
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">System Role</label>
                  <select 
                    value={newUser.role}
                    onChange={(e) => setNewUser({...newUser, role: e.target.value})}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold"
                  >
                    <option value="STUDENT">Student</option>
                    <option value="INSTRUCTOR">Instructor</option>
                    <option value="ADMIN">Administrator</option>
                    <option value="MANAGER">Manager</option>
                    <option value="CDACC">CDACC Auditor</option>
                  </select>
                </div>

                {newUser.role === 'STUDENT' && (
                  <>
                    <div className="space-y-2 animate-in slide-in-from-top-2 duration-200">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Registration Number</label>
                      <input 
                        type="text"
                        value={newUser.registration_number}
                        onChange={(e) => setNewUser({...newUser, registration_number: e.target.value.toUpperCase()})}
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold"
                        placeholder="STU/001/2024"
                      />
                    </div>

                    <div className="space-y-2 animate-in slide-in-from-top-2 duration-200">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                        CDACC Reg No.
                      </label>
                      <input 
                        type="text"
                        value={newUser.cdacc_registration_number || ''}
                        onChange={(e) => setNewUser({...newUser, cdacc_registration_number: e.target.value.toUpperCase()})}
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-[#0000FE]/20 outline-none font-bold"
                        placeholder="Optional (e.g. CDACC/001)"
                      />
                    </div>
                    
                    <div className="space-y-2 animate-in slide-in-from-top-2 duration-200">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Intake</label>
                      <select 
                        value={newUser.intake}
                        onChange={(e) => setNewUser({...newUser, intake: e.target.value})}
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold"
                      >
                        <option value="JANUARY">January Intake</option>
                        <option value="MAY">May Intake</option>
                        <option value="SEPTEMBER">September Intake</option>
                      </select>
                    </div>

                    <div className="space-y-2 animate-in slide-in-from-top-2 duration-200">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">School Filter</label>
                      <select 
                        value={filterSchool}
                        onChange={(e) => setFilterSchool(e.target.value)}
                        className="w-full px-4 py-3 bg-white border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold"
                      >
                        <option value="">All Schools</option>
                        {schools.map(s => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-2 animate-in slide-in-from-top-2 duration-200">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Course</label>
                      <select 
                        value={newUser.course}
                        onChange={(e) => setNewUser({...newUser, course: e.target.value})}
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold"
                      >
                        <option value="">Select Course</option>
                        {courses
                          .filter(c => !filterSchool || ((c.school ?? c.school_id ?? '')).toString() === filterSchool.toString())
                          .map(c => (
                            <option key={c.id} value={c.id}>{c.name}{(c.level_display || c.level) ? ` (${c.level_display || c.level})` : ''}</option>
                          ))}
                      </select>
                    </div>

                    <div className="space-y-2 animate-in slide-in-from-top-2 duration-200">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Semester</label>
                      <select 
                        value={newUser.semester}
                        onChange={(e) => setNewUser({...newUser, semester: e.target.value})}
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold"
                      >
                        <option value="">Select Semester</option>
                        {semesters.filter(s => ((s.course ?? s.course_id ?? '')).toString() === (newUser.course || '').toString()).map(s => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                {newUser.role === 'INSTRUCTOR' && (
                  <>
                    <div className="space-y-2 animate-in slide-in-from-top-2 duration-200">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">School</label>
                      <select 
                        value={filterSchool}
                        onChange={(e) => setFilterSchool(e.target.value)}
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold"
                      >
                        <option value="">Select School</option>
                        {schools.map(s => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-2 animate-in slide-in-from-top-2 duration-200">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Course</label>
                      <select 
                        value={newUser.course}
                        onChange={(e) => setNewUser({...newUser, course: e.target.value})}
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold"
                      >
                        <option value="">Select Course</option>
                        {courses
                          .filter(c => !filterSchool || ((c.school ?? c.school_id ?? '')).toString() === filterSchool.toString())
                          .map(c => (
                            <option key={c.id} value={c.id}>{c.name}{(c.level_display || c.level) ? ` (${c.level_display || c.level})` : ''}</option>
                          ))}
                      </select>
                    </div>
                  </>
                )}

                <div className="flex gap-3 pt-4 col-span-2">
                  <button 
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full px-6 py-4 bg-[#0000FE] text-white font-black rounded-2xl shadow-lg shadow-blue-100 hover:bg-[#0000FE] disabled:opacity-50 transition-all"
                  >
                    {isSubmitting ? 'Creating Account...' : 'Confirm and Create User'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Edit Modal */}
      {editingUser && createPortal(
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] overflow-y-auto p-4 md:p-8 animate-in fade-in duration-200">
          <div className="min-h-full flex items-center justify-center py-8">
            <div className="bg-white rounded-[32px] w-full max-w-3xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom-8 duration-300 relative">
              <div className="p-8 border-b border-slate-50 sticky top-0 bg-white z-10 shadow-sm">
                <h2 className="text-2xl font-black text-slate-800 tracking-tight">Edit User</h2>
                <p className="text-slate-500 font-medium text-sm">Updating profile for {editingUser.username}</p>
                <button onClick={() => setEditingUser(null)} className="absolute right-8 top-8 text-slate-400 hover:text-slate-600 font-black">Close</button>
              </div>
              
              <form onSubmit={handleUpdate} className="p-8 space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Reg No.</label>
                    <input 
                      type="text"
                      value={editingUser.registration_number || ''}
                      onChange={(e) => setEditingUser({...editingUser, registration_number: e.target.value.toUpperCase()})}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Role</label>
                    <select 
                      value={editingUser.role}
                      onChange={(e) => setEditingUser({...editingUser, role: e.target.value})}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold"
                    >
                      <option value="STUDENT">Student</option>
                      <option value="INSTRUCTOR">Instructor</option>
                      <option value="ADMIN">Admin</option>
                      <option value="MANAGER">Manager</option>
                      <option value="CDACC">CDACC Auditor</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                  <div className="flex justify-between items-center mb-2">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-2">
                      <Key size={12} /> Reset Password
                    </label>
                    {editingUser.role === 'STUDENT' && (
                      <button
                        type="button"
                        onClick={() => {
                          const regNo = editingUser.registration_number || editingUser.username;
                          if (regNo) {
                            setEditingUser({
                              ...editingUser,
                              new_password: regNo
                            });
                            alert(`Password set in form to: ${regNo}. Click 'Save Changes' to confirm.`);
                          } else {
                            alert("No registration number or username found to reset to.");
                          }
                        }}
                        className="text-[9px] font-black uppercase tracking-wider text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-100 px-2.5 py-1.5 rounded-lg transition-all"
                      >
                        Use Reg No / Username
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input 
                      type={showPassword ? "text" : "password"}
                      value={editingUser.new_password || ''}
                      onChange={(e) => setEditingUser({...editingUser, new_password: e.target.value})}
                      className="w-full px-4 py-3 bg-white border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold"
                      placeholder="Type new password..."
                    />
                  </div>
                  <p className="text-[9px] text-slate-400 font-medium mt-2">Leave blank to keep current.</p>
                </div>

                {['STUDENT', 'INSTRUCTOR'].includes(editingUser.role) && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Course</label>
                      <select 
                        value={editingUser.course || ''}
                        onChange={(e) => setEditingUser({...editingUser, course: e.target.value, semester: ''})}
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl outline-none font-bold"
                      >
                        <option value="">Select Course</option>
                        {courses.map(c => <option key={c.id} value={c.id}>{c.name}{(c.level_display || c.level) ? ` (${c.level_display || c.level})` : ''}</option>)}
                      </select>
                    </div>

                    {editingUser.role === 'STUDENT' && editingUser.course && (
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Semester/Grade</label>
                        <select 
                          value={editingUser.semester || ''}
                          onChange={(e) => setEditingUser({...editingUser, semester: e.target.value})}
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl outline-none font-bold"
                        >
                          <option value="">Select Semester/Grade</option>
                          {semesters
                            .filter(s => s.course?.toString() === editingUser.course?.toString())
                            .map(s => (
                              <option key={s.id} value={s.id}>{s.name}</option>
                            ))
                          }
                        </select>
                      </div>
                    )}

                    {editingUser.role === 'STUDENT' && (
                      <>
                        <div className="space-y-2">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                            CDACC Reg No.
                          </label>
                          <input 
                            type="text"
                            value={editingUser.cdacc_registration_number || ''}
                            onChange={(e) => setEditingUser({...editingUser, cdacc_registration_number: e.target.value.toUpperCase()})}
                            className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-[#0000FE]/20 outline-none font-bold"
                            placeholder="Optional (e.g. CDACC/001)"
                          />
                        </div>

                        {editingUser.course && editingUser.semester && (
                          <div className="space-y-3 bg-blue-50/30 p-4 rounded-2xl border border-blue-100 mt-2">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <label className="text-[10px] font-black text-blue-700 uppercase tracking-widest block">
                                Quick-Register Units
                              </label>
                              <div className="flex items-center gap-3">
                                <label className="flex items-center gap-1.5 text-[10px] font-black text-[#0000FE] uppercase cursor-pointer">
                                  <input 
                                    type="checkbox"
                                    checked={registerOnSave}
                                    onChange={(e) => setRegisterOnSave(e.target.checked)}
                                    className="rounded border-slate-300 text-blue-600 focus:ring-[#0000FE]"
                                  />
                                  <span>On Save</span>
                                </label>
                                <label className="flex items-center gap-1.5 text-[10px] font-black text-red-600 uppercase cursor-pointer" title="Rejects student's other active unit registrations not checked above">
                                  <input 
                                    type="checkbox"
                                    checked={replaceExisting}
                                    onChange={(e) => setReplaceExisting(e.target.checked)}
                                    className="rounded border-slate-300 text-red-600 focus:ring-red-500"
                                  />
                                  <span>Replace Existing</span>
                                </label>
                              </div>
                            </div>
                            
                            <div className="space-y-2 max-h-32 overflow-y-auto pr-1 bg-white p-3 rounded-xl border border-slate-100">
                              {(() => {
                                const courseSemesterUnits = units.filter(u => 
                                  u.course?.toString() === editingUser.course?.toString() && 
                                  u.semester?.toString() === editingUser.semester?.toString()
                                );
                                
                                if (courseSemesterUnits.length === 0) {
                                  return <p className="text-xs text-slate-400 italic">No units found for this course & semester.</p>;
                                }
                                
                                return courseSemesterUnits.map(u => {
                                  const isChecked = selectedBatchUnits.includes(u.id);
                                  return (
                                    <label key={u.id} className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                                      <input 
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={() => {
                                          setSelectedBatchUnits(prev => 
                                            isChecked ? prev.filter(id => id !== u.id) : [...prev, u.id]
                                          );
                                        }}
                                        className="rounded border-slate-300 text-blue-600 focus:ring-[#0000FE]"
                                      />
                                      <span>{u.code}: {u.name}</span>
                                    </label>
                                  );
                                });
                              })()}
                            </div>
                            
                            <button
                              type="button"
                              onClick={handleBatchRegister}
                              disabled={isBatchRegistering || selectedBatchUnits.length === 0}
                              className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-black rounded-xl shadow transition-all disabled:opacity-50"
                            >
                              {isBatchRegistering ? 'Registering...' : `Register & Approve Checked (${selectedBatchUnits.length})`}
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {editingUser.role === 'STUDENT' && (
                  <div className="space-y-4 pt-4 border-t border-slate-100">
                    <div className="flex justify-between items-center">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Registered Units ({studentRegistrations.length})</label>
                      <button
                        type="button"
                        onClick={() => { setShowAddUnit(v => !v); setAddUnitId(''); setAddingSemesterId(''); }}
                        className="text-[9px] font-black uppercase tracking-wider text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-100 px-2.5 py-1.5 rounded-lg transition-all"
                      >
                        {showAddUnit ? '✕ Cancel' : '+ Add Unit'}
                      </button>
                    </div>

                    {showAddUnit && (
                      <div className="bg-blue-50/60 border border-blue-100 rounded-2xl p-4 space-y-3">
                        <p className="text-[10px] font-black text-blue-700 uppercase tracking-widest">Register Student to a Unit</p>
                        <select
                          value={addUnitId}
                          onChange={(e) => setAddUnitId(e.target.value)}
                          className="w-full px-3 py-2.5 bg-white border border-blue-100 rounded-xl text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-200"
                        >
                          <option value="">Select a unit...</option>
                          {units
                            .filter(u => u.course === editingUser.course || !editingUser.course)
                            .map(u => (
                              <option key={u.id} value={u.id}>{u.code}: {u.name}</option>
                            ))}
                        </select>
                        <select
                          value={addingSemesterId}
                          onChange={(e) => setAddingSemesterId(e.target.value)}
                          className="w-full px-3 py-2.5 bg-white border border-blue-100 rounded-xl text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-200"
                        >
                          <option value="">Use student's current semester</option>
                          {semesters.map(s => (
                            <option key={s.id} value={s.id}>{s.name}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={handleDirectAssign}
                          disabled={!addUnitId || isAddingUnit}
                          className="w-full py-2.5 bg-blue-600 text-white text-xs font-black rounded-xl hover:bg-blue-700 disabled:opacity-50 transition-all"
                        >
                          {isAddingUnit ? 'Registering...' : 'Register & Approve'}
                        </button>
                      </div>
                    )}

                    {loadingRegistrations ? (
                      <div className="text-xs text-slate-400 animate-pulse font-medium">Loading registered units...</div>
                    ) : studentRegistrations.length === 0 ? (
                      <div className="text-xs text-slate-400 italic">No units registered.</div>
                    ) : (
                      <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                        {studentRegistrations.map((reg) => (
                          <div key={reg.id} className="flex justify-between items-center bg-slate-50 p-3 rounded-xl border border-slate-100 text-xs">
                            <div className="min-w-0 flex-1 pr-2">
                              <p className="font-bold text-slate-700 truncate">{reg.unit_code}: {reg.unit_name}</p>
                              <p className="text-[10px] text-slate-400 font-medium">{reg.semester_name || 'No Semester'}</p>
                            </div>
                            <div>
                              <button
                                type="button"
                                onClick={() => handleToggleRegistration(reg)}
                                className={`px-3 py-1.5 rounded-lg font-black uppercase tracking-wider text-[9px] transition-all shadow-sm ${
                                  reg.status === 'APPROVED' 
                                    ? 'bg-emerald-50 text-emerald-700 hover:bg-red-50 hover:text-red-700 border border-emerald-100 hover:border-red-100' 
                                    : 'bg-slate-100 text-slate-500 hover:bg-blue-50 hover:text-blue-700 border border-slate-200 hover:border-blue-100'
                                }`}
                              >
                                {reg.status === 'APPROVED' ? 'Active' : 'Inactive'}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex gap-3 pt-4">
                  <button type="button" onClick={() => setEditingUser(null)} className="flex-1 px-6 py-4 bg-slate-50 text-slate-500 font-black rounded-2xl hover:bg-slate-100">Cancel</button>
                  <button type="submit" disabled={isSubmitting} className="flex-1 px-6 py-4 bg-[#0000FE] text-white font-black rounded-2xl shadow-lg hover:bg-[#0000FE] disabled:opacity-50">
                    {isSubmitting ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Hero Header */}
      <div className="bg-gradient-to-r from-slate-900 via-[#0b1548] to-[#0000FE] rounded-[28px] p-6 sm:p-8 text-white shadow-xl shadow-blue-900/10 flex flex-col xl:flex-row xl:items-center justify-between gap-6">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-white/10 border border-white/15 rounded-full text-[10px] font-black uppercase tracking-widest text-blue-200 mb-2">
            <ShieldCheck size={12} /> Registry &amp; Access Control
          </span>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">User Management</h1>
          <p className="text-blue-100/80 font-medium text-sm mt-1">Manage student, instructor, and admin accounts, unit allocations, and transcripts.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button 
            onClick={() => handleGlobalStudentDownload('pdf')}
            className="flex items-center gap-1.5 px-3.5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-black rounded-xl border border-white/15 transition-all text-xs"
            title="Download Students PDF"
          >
            <FileText size={15} />
            Students PDF
          </button>
          <button 
            onClick={handleDownloadInstructorsPDF}
            className="flex items-center gap-1.5 px-3.5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-black rounded-xl border border-white/15 transition-all text-xs"
            title="Download Instructors PDF"
          >
            <Users size={15} />
            Instructors PDF
          </button>
          <button
            onClick={() => setShowBulkAssignModal(true)}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-emerald-400 hover:bg-emerald-300 text-slate-900 font-black rounded-xl shadow transition-all text-xs"
            title="Bulk Assign Units to Multiple Students"
          >
            <BookOpen size={15} />
            Bulk Assign Units
          </button>
          <button
            onClick={() => setIsAdding(true)}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-white text-[#0000FE] font-black rounded-xl shadow-lg hover:bg-blue-50 transition-all text-xs uppercase tracking-wider"
          >
            <Plus size={16} /> Add User
          </button>
        </div>
      </div>

      {/* Role KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            key: '',
            label: 'Total Accounts',
            count: users.length,
            icon: Users,
            delay: '0ms',
            bar: 'from-[#0000FE] to-indigo-500',
            orb: 'bg-blue-400/25',
            iconIdle: 'bg-blue-50 text-[#0000FE]',
            iconActive: 'bg-gradient-to-br from-[#0000FE] to-indigo-600 text-white shadow-md shadow-blue-500/30',
            activeRing: 'border-blue-400 ring-4 ring-blue-500/10 shadow-lg shadow-blue-500/10',
            hoverShadow: 'hover:border-blue-300 hover:shadow-blue-500/10',
            dot: 'bg-[#0000FE]'
          },
          {
            key: 'STUDENT',
            label: 'Students',
            count: users.filter(x => x.role === 'STUDENT').length,
            icon: User,
            delay: '75ms',
            bar: 'from-emerald-500 to-teal-400',
            orb: 'bg-emerald-400/25',
            iconIdle: 'bg-emerald-50 text-emerald-600',
            iconActive: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/30',
            activeRing: 'border-emerald-400 ring-4 ring-emerald-500/10 shadow-lg shadow-emerald-500/10',
            hoverShadow: 'hover:border-emerald-300 hover:shadow-emerald-500/10',
            dot: 'bg-emerald-500'
          },
          {
            key: 'INSTRUCTOR',
            label: 'Instructors',
            count: users.filter(x => x.role === 'INSTRUCTOR').length,
            icon: BookOpen,
            delay: '150ms',
            bar: 'from-indigo-500 to-violet-500',
            orb: 'bg-indigo-400/25',
            iconIdle: 'bg-indigo-50 text-indigo-600',
            iconActive: 'bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/30',
            activeRing: 'border-indigo-400 ring-4 ring-indigo-500/10 shadow-lg shadow-indigo-500/10',
            hoverShadow: 'hover:border-indigo-300 hover:shadow-indigo-500/10',
            dot: 'bg-indigo-500'
          },
          {
            key: 'ADMIN',
            label: 'Admins & Auditors',
            count: users.filter(x => ['ADMIN', 'MANAGER', 'DIRECTOR', 'CDACC'].includes(x.role)).length,
            icon: ShieldCheck,
            delay: '225ms',
            bar: 'from-purple-500 to-fuchsia-500',
            orb: 'bg-purple-400/25',
            iconIdle: 'bg-purple-50 text-purple-600',
            iconActive: 'bg-gradient-to-br from-purple-500 to-fuchsia-600 text-white shadow-md shadow-purple-500/30',
            activeRing: 'border-purple-400 ring-4 ring-purple-500/10 shadow-lg shadow-purple-500/10',
            hoverShadow: 'hover:border-purple-300 hover:shadow-purple-500/10',
            dot: 'bg-purple-500'
          }
        ].map((card) => {
          const IconComp = card.icon;
          const isActive = card.key === '' ? roleFilter === '' : roleFilter === card.key;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => setRoleFilter(card.key === '' ? '' : (roleFilter === card.key ? '' : card.key))}
              style={{ animationDelay: card.delay, animationFillMode: 'both' }}
              className={`group relative overflow-hidden text-left bg-white rounded-2xl p-5 border transition-all duration-300 hover:-translate-y-1 hover:shadow-xl active:scale-[0.98] animate-in fade-in slide-in-from-bottom-3 ${
                isActive ? card.activeRing : `border-slate-200/70 shadow-xs ${card.hoverShadow}`
              }`}
            >
              <div className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${card.bar} transition-opacity duration-300 ${isActive ? 'opacity-100' : 'opacity-40 group-hover:opacity-100'}`} />
              <div className={`pointer-events-none absolute -right-6 -top-6 w-24 h-24 rounded-full blur-2xl transition-opacity duration-500 ${card.orb} ${isActive ? 'opacity-70' : 'opacity-0 group-hover:opacity-70'}`} />

              <div className="relative flex items-center justify-between gap-3">
                <div className="flex items-center gap-4">
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-all duration-300 group-hover:scale-110 group-hover:rotate-3 ${isActive ? card.iconActive : card.iconIdle}`}>
                    <IconComp size={22} />
                  </div>
                  <div>
                    <p className="text-2xl font-black text-slate-800 leading-none tracking-tight transition-transform duration-300 group-hover:translate-x-0.5">
                      {card.count}
                    </p>
                    <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mt-1.5">
                      {card.label}
                    </p>
                  </div>
                </div>
                {isActive && (
                  <span className="relative flex h-2.5 w-2.5 shrink-0">
                    <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${card.dot}`}></span>
                    <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${card.dot}`}></span>
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className="bg-white rounded-[28px] shadow-sm border border-slate-200/80 overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-500">
        <div className="p-5 border-b border-slate-100 flex flex-col lg:flex-row gap-3 bg-slate-50/40">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
            <input 
              type="text" 
              placeholder="Search users by name, email, reg no, or CDACC no..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-bold text-xs text-slate-700"
            />
          </div>
          <div className="flex flex-wrap gap-2.5">
            <select 
              value={roleFilter} 
              onChange={(e) => setRoleFilter(e.target.value)} 
              className="px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl font-bold text-xs text-slate-600 outline-none"
            >
              <option value="">All Roles</option>
              <option value="STUDENT">Students</option>
              <option value="INSTRUCTOR">Instructors</option>
              <option value="ADMIN">Admins</option>
              <option value="MANAGER">Managers</option>
              <option value="CDACC">Auditors</option>
            </select>

            <select 
              value={listSchoolFilter} 
              onChange={(e) => {
                setListSchoolFilter(e.target.value);
                setListCourseFilter(''); // Reset course filter when school changes
              }} 
              className="px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl font-bold text-xs text-slate-600 outline-none"
            >
              <option value="">All Schools</option>
              {schools.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>

            <select 
              value={listCourseFilter} 
              onChange={(e) => setListCourseFilter(e.target.value)} 
              className="px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl font-bold text-xs text-slate-600 outline-none"
            >
              <option value="">All Courses</option>
              {courses
                .filter(c => !listSchoolFilter || ((c.school ?? c.school_id ?? '')).toString() === listSchoolFilter.toString())
                .map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
            </select>

            <select 
              value={listIntakeFilter} 
              onChange={(e) => setListIntakeFilter(e.target.value)} 
              className="px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl font-bold text-xs text-slate-600 outline-none"
            >
              <option value="">All Intakes</option>
              <option value="JANUARY">January</option>
              <option value="MAY">May</option>
              <option value="SEPTEMBER">September</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100">
                <th className="px-6 py-4 text-[10px] font-black uppercase tracking-wider text-slate-400">User</th>
                <th className="px-6 py-4 text-[10px] font-black uppercase tracking-wider text-slate-400">Registration No.</th>
                <th className="px-6 py-4 text-[10px] font-black uppercase tracking-wider text-slate-400">Course &amp; Registered Units</th>
                <th className="px-6 py-4 text-[10px] font-black uppercase tracking-wider text-slate-400">Role</th>
                <th className="px-6 py-4 text-[10px] font-black uppercase tracking-wider text-slate-400 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.map((u, idx) => {
                const regUnits = u.registered_units || [];
                const displayName = u.full_name || u.username || 'U';
                const initials = displayName.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() || '').join('');
                return (
                <tr
                  key={u.id}
                  style={{ animationDelay: `${Math.min(idx, 12) * 35}ms`, animationFillMode: 'both' }}
                  className="hover:bg-blue-50/40 transition-all duration-200 group animate-in fade-in slide-in-from-left-2"
                >
                  <td className="px-6 py-4 relative">
                    <div className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#0000FE] scale-y-0 group-hover:scale-y-100 transition-transform duration-200 origin-center" />
                    <div className="flex items-center gap-3.5">
                      <div className={`w-10 h-10 rounded-2xl font-black text-xs flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3 shadow-xs ${
                        u.role === 'STUDENT'
                          ? 'bg-gradient-to-br from-blue-600 to-indigo-600 text-white'
                          : u.role === 'INSTRUCTOR'
                            ? 'bg-indigo-100 text-indigo-700'
                            : 'bg-slate-800 text-white'
                      }`}>
                        {initials || 'U'}
                      </div>
                      <div className="min-w-0">
                        <p className="font-black text-slate-800 text-sm truncate group-hover:text-[#0000FE] transition-colors">{displayName}</p>
                        <p className="text-[11px] font-medium text-slate-400 truncate">{u.email || u.username}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 font-mono text-xs text-slate-600 font-bold">
                    <div>{u.registration_number || 'N/A'}</div>
                    {u.cdacc_registration_number && (
                      <span className="inline-block mt-1 px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[10px] font-black">
                        CDACC: {u.cdacc_registration_number}
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    {u.role === 'STUDENT' ? (
                      <div className="space-y-1.5">
                        {u.course_display && (
                          <div className="text-xs font-bold text-slate-700">
                            {u.course_display}{u.semester_display ? ` • ${u.semester_display}` : ''}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {regUnits.slice(0, 3).map((ru) => (
                            <span
                              key={ru.unit_id}
                              title={`${ru.code} - ${ru.name} (${ru.status})`}
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-black border ${
                                ru.status === 'APPROVED'
                                  ? 'bg-blue-50 text-[#0000FE] border-blue-200'
                                  : 'bg-amber-50 text-amber-700 border-amber-200'
                              }`}
                            >
                              {ru.code || ru.name}
                            </span>
                          ))}
                          {regUnits.length > 3 && (
                            <span className="px-2 py-0.5 rounded-lg text-[10px] font-black bg-slate-100 text-slate-600">
                              +{regUnits.length - 3} more
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setViewingUnitsStudent(u)}
                            className="px-2.5 py-0.5 rounded-lg text-[10px] font-black bg-slate-100 hover:bg-[#0000FE] hover:text-white text-slate-600 transition-all hover:-translate-y-0.5 active:scale-95 inline-flex items-center gap-1"
                          >
                            <BookOpen size={11} />
                            {regUnits.length > 0 ? `View All (${regUnits.length})` : 'No Units (Assign)'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400 font-medium">{u.course_display || '—'}</span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase ${roleColors[u.role] || 'bg-slate-100 text-slate-600'}`}>
                      {u.role}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {u.role === 'STUDENT' && (
                        <>
                          <button 
                            onClick={() => {
                              setSelectedTranscriptStudent(u);
                              setSelectedTranscriptSemesterId('');
                              setTranscriptPdfUrl(null);
                              setTranscriptError(null);
                            }}
                            className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white rounded-xl inline-flex items-center gap-1 text-[11px] font-black transition-all hover:-translate-y-0.5 active:scale-95"
                            title="View provisional transcript/results"
                          >
                            <FileText size={13} /> Transcript
                          </button>
                          <button 
                            onClick={() => handleResetToRegNo(u)} 
                            className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white rounded-xl inline-flex items-center gap-1 text-[11px] font-black transition-all hover:-translate-y-0.5 active:scale-95"
                            title="Reset password to registration number"
                          >
                            <Key size={13} /> Reset
                          </button>
                        </>
                      )}
                      <button onClick={() => setEditingUser(u)} className="p-2 bg-slate-100 hover:bg-[#0000FE] text-slate-600 hover:text-white rounded-xl transition-all hover:-translate-y-0.5 active:scale-95" title="Edit User"><MoreVertical size={15} /></button>
                      <button onClick={() => handleDeleteUser(u.id)} className="p-2 bg-slate-100 hover:bg-red-500 text-slate-500 hover:text-white rounded-xl transition-all hover:-translate-y-0.5 active:scale-95" title="Delete User"><Trash2 size={15} /></button>
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {toast && (
        <div className="fixed bottom-6 right-6 bg-slate-900/95 backdrop-blur-md text-white px-6 py-4 rounded-3xl shadow-2xl border border-slate-800 z-50 animate-in slide-in-from-bottom-5 duration-300 flex items-center gap-4 max-w-md">
          <div className="w-10 h-10 bg-emerald-500/20 text-emerald-400 rounded-full flex items-center justify-center shrink-0">
            <CheckCircle size={20} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-black tracking-tight">{toast.message}</p>
            {toast.username && (
              <div className="flex items-center gap-2 mt-2 bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-700/50">
                <span className="text-xs font-bold text-slate-300 truncate">
                  Username: <span className="text-white font-mono">{toast.username}</span>
                </span>
                <button 
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(toast.username);
                    alert(`Username "${toast.username}" copied to clipboard!`);
                  }}
                  className="text-xs font-black text-blue-400 hover:text-blue-300 transition-colors ml-auto shrink-0"
                >
                  Copy
                </button>
              </div>
            )}
          </div>
          <button type="button" onClick={() => setToast(null)} className="text-slate-400 hover:text-white font-bold text-xs ml-2">✕</button>
        </div>
      )}

      {/* Bulk Assign Units to Students Modal */}
      {showBulkAssignModal && createPortal(
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-[32px] w-full max-w-5xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-6 sm:p-8 border-b border-slate-100 flex justify-between items-center">
              <div>
                <h2 className="text-xl font-black text-slate-800">Bulk Assign Units to Students</h2>
                <p className="text-xs font-bold text-slate-500 mt-0.5">Select any students and any units across courses or modules.</p>
              </div>
              <button onClick={() => setShowBulkAssignModal(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Left: Students Checklist */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">1. Select Students ({bulkStudentIds.length})</h3>
                  <button
                    type="button"
                    onClick={() => setBulkStudentIds([])}
                    className="text-[11px] font-black text-slate-400 hover:text-slate-600"
                  >
                    Clear
                  </button>
                </div>
                <input
                  type="text"
                  value={bulkStudentSearch}
                  onChange={(e) => setBulkStudentSearch(e.target.value)}
                  placeholder="Search students by name, reg no, or CDACC..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none"
                />
                <div className="max-h-72 overflow-y-auto space-y-1.5 border border-slate-100 rounded-2xl p-2.5 bg-slate-50/50">
                  {users
                    .filter(u => u.role === 'STUDENT')
                    .filter(u => {
                      const q = bulkStudentSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (u.full_name || '').toLowerCase().includes(q) ||
                        (u.registration_number || '').toLowerCase().includes(q) ||
                        (u.cdacc_registration_number || '').toLowerCase().includes(q) ||
                        (u.course_display || '').toLowerCase().includes(q);
                    })
                    .map(st => {
                      const checked = bulkStudentIds.includes(st.id);
                      return (
                        <label key={st.id} className="flex items-center gap-3 p-2.5 bg-white rounded-xl border border-slate-100 cursor-pointer hover:border-blue-200">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => setBulkStudentIds(prev => checked ? prev.filter(id => id !== st.id) : [...prev, st.id])}
                            className="rounded text-[#0000FE]"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800 truncate">{st.full_name || st.username}</p>
                            <p className="text-[10px] text-slate-400 font-mono">
                              {st.cdacc_registration_number ? `CDACC: ${st.cdacc_registration_number}` : (st.registration_number || st.username)}
                              {st.course_display ? ` • ${st.course_display}` : ''}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                </div>
              </div>

              {/* Right: Units Checklist */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">2. Select Units ({bulkUnitIds.length})</h3>
                  <button
                    type="button"
                    onClick={() => setBulkUnitIds([])}
                    className="text-[11px] font-black text-slate-400 hover:text-slate-600"
                  >
                    Clear
                  </button>
                </div>
                <input
                  type="text"
                  value={bulkUnitSearch}
                  onChange={(e) => setBulkUnitSearch(e.target.value)}
                  placeholder="Search units by code, name, or course..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none"
                />
                <div className="max-h-72 overflow-y-auto space-y-1.5 border border-slate-100 rounded-2xl p-2.5 bg-slate-50/50">
                  {units
                    .filter(un => {
                      const q = bulkUnitSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (un.name || '').toLowerCase().includes(q) ||
                        (un.code || '').toLowerCase().includes(q) ||
                        (un.course_name || '').toLowerCase().includes(q) ||
                        (un.semester_name || '').toLowerCase().includes(q);
                    })
                    .map(un => {
                      const checked = bulkUnitIds.includes(un.id);
                      return (
                        <label key={un.id} className="flex items-center gap-3 p-2.5 bg-white rounded-xl border border-slate-100 cursor-pointer hover:border-blue-200">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => setBulkUnitIds(prev => checked ? prev.filter(id => id !== un.id) : [...prev, un.id])}
                            className="rounded text-[#0000FE]"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800 truncate">{un.code ? `${un.code} - ` : ''}{un.name}</p>
                            <p className="text-[10px] text-slate-400 font-bold truncate">
                              {[un.course_name, un.semester_name].filter(Boolean).join(' • ') || 'General'}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulkReplaceExisting}
                  onChange={(e) => setBulkReplaceExisting(e.target.checked)}
                  className="rounded text-[#0000FE]"
                />
                Replace students&apos; existing registered units
              </label>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowBulkAssignModal(false)}
                  className="px-5 py-2.5 bg-slate-100 text-slate-600 font-black rounded-xl text-xs uppercase tracking-wider"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isBulkAssigning || bulkStudentIds.length === 0 || bulkUnitIds.length === 0}
                  onClick={handleBulkAssignUnitsToStudents}
                  className="px-6 py-2.5 bg-[#0000FE] hover:bg-blue-700 text-white font-black rounded-xl text-xs uppercase tracking-wider disabled:opacity-50"
                >
                  {isBulkAssigning ? 'Assigning...' : `Assign ${bulkUnitIds.length} Unit(s) to ${bulkStudentIds.length} Student(s)`}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* View Registered Units Modal */}
      {viewingUnitsStudent && createPortal(
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-[32px] w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="p-6 sm:p-8 border-b border-slate-100 flex justify-between items-center">
              <div>
                <h2 className="text-xl font-black text-slate-800">Registered Units</h2>
                <p className="text-xs font-bold text-slate-500 mt-0.5">
                  {viewingUnitsStudent.full_name || viewingUnitsStudent.username} &bull;{' '}
                  {viewingUnitsStudent.cdacc_registration_number
                    ? `CDACC: ${viewingUnitsStudent.cdacc_registration_number}`
                    : (viewingUnitsStudent.registration_number || 'No Reg No')}
                </p>
              </div>
              <button onClick={() => setViewingUnitsStudent(null)} className="text-slate-400 hover:text-slate-600 p-1">
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 sm:p-8">
              {(viewingUnitsStudent.registered_units || []).length === 0 ? (
                <div className="p-10 text-center bg-slate-50 rounded-2xl border border-slate-100 text-xs font-bold text-slate-400">
                  This student has no registered units yet.
                </div>
              ) : (
                <div className="border border-slate-100 rounded-2xl overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-black uppercase text-slate-400">
                        <th className="px-4 py-3">Code</th>
                        <th className="px-4 py-3">Unit Name</th>
                        <th className="px-4 py-3">Module</th>
                        <th className="px-4 py-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {viewingUnitsStudent.registered_units.map((ru) => (
                        <tr key={ru.unit_id}>
                          <td className="px-4 py-3 font-mono font-bold text-slate-700">{ru.code}</td>
                          <td className="px-4 py-3 font-bold text-slate-800">{ru.name}</td>
                          <td className="px-4 py-3 text-slate-500 font-medium">{ru.semester_name || '—'}</td>
                          <td className="px-4 py-3 text-center">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              ru.status === 'APPROVED' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                            }`}>
                              {ru.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="p-5 border-t border-slate-100 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  const st = viewingUnitsStudent;
                  setViewingUnitsStudent(null);
                  setEditingUser(st);
                }}
                className="px-5 py-2.5 bg-[#0000FE] hover:bg-blue-700 text-white font-black rounded-xl text-xs uppercase tracking-wider"
              >
                Manage / Assign Units
              </button>
              <button
                type="button"
                onClick={() => setViewingUnitsStudent(null)}
                className="px-5 py-2.5 bg-slate-100 text-slate-600 font-black rounded-xl text-xs uppercase tracking-wider"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* View Transcript Modal */}
      {selectedTranscriptStudent && (
        <div className="fixed inset-0 bg-slate-50 z-50 animate-in fade-in duration-200 flex flex-col w-screen h-screen overflow-hidden">
          {/* Header */}
          <div className="px-8 py-6 border-b border-slate-200/80 flex justify-between items-center bg-white z-10 shadow-sm shrink-0">
            <div>
              <h2 className="text-2xl font-black text-slate-800 tracking-tight flex items-center gap-2">
                <FileText className="text-[#0000FE]" size={24} /> Student Transcript
              </h2>
              <p className="text-slate-500 font-medium text-sm mt-0.5">
                Viewing provisional results for <span className="text-slate-800 font-bold">{selectedTranscriptStudent.full_name || selectedTranscriptStudent.username}</span> ({selectedTranscriptStudent.registration_number || 'No Reg No'})
              </p>
            </div>
            <button 
              onClick={() => {
                setSelectedTranscriptStudent(null);
                setSelectedTranscriptSemesterId('');
                setTranscriptPdfUrl(null);
                setTranscriptError(null);
              }} 
              className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-sm rounded-xl transition-all flex items-center gap-2 border border-slate-200/50"
            >
              ✕ Close Window
            </button>
          </div>

          {/* Body */}
          <div className="p-8 flex-1 flex flex-col min-h-0 space-y-6 overflow-hidden">
            {/* Control Panel */}
            <div className="flex flex-col md:flex-row gap-4 items-end bg-white p-6 rounded-2xl border border-slate-200/60 shadow-sm shrink-0">
              <div className="flex-1">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">
                  Select Module/Semester:
                </label>
                <select
                  value={selectedTranscriptSemesterId}
                  onChange={(e) => {
                    setSelectedTranscriptSemesterId(e.target.value);
                    setTranscriptPdfUrl(null);
                    setTranscriptError(null);
                  }}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-700 outline-none focus:ring-2 focus:ring-primary-500/20"
                >
                  <option value="">-- Select Semester --</option>
                  {semesters
                    .filter(s => ((s.course ?? s.course_id ?? '')).toString() === (selectedTranscriptStudent.course || '').toString())
                    .map(s => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))
                  }
                </select>
              </div>
              <button
                type="button"
                onClick={handleLoadTranscript}
                disabled={loadingTranscriptPdf || !selectedTranscriptSemesterId}
                className="px-6 py-3 bg-[#00b074] hover:bg-[#008f5d] text-white font-black rounded-xl text-sm transition-all disabled:opacity-50 flex items-center gap-2 shadow-sm shrink-0 h-[46px]"
              >
                {loadingTranscriptPdf ? 'Loading...' : 'Load Transcript'}
              </button>
              {transcriptPdfUrl && (
                <button
                  type="button"
                  onClick={handleDownloadTranscript}
                  className="px-6 py-3 bg-[#0000FE] hover:bg-blue-700 text-white font-black rounded-xl text-sm transition-all flex items-center gap-2 shadow-md shrink-0 h-[46px]"
                >
                  <Download size={16} />
                  Download
                </button>
              )}
            </div>

            {transcriptError && (
              <div className="p-4 bg-red-50 text-red-700 text-sm font-bold rounded-2xl border border-red-100 shrink-0">
                {transcriptError}
              </div>
            )}

            {/* Content Area */}
            <div className="flex-1 min-h-0 bg-white rounded-2xl border border-slate-200/60 shadow-sm overflow-hidden flex flex-col">
              {transcriptPdfUrl ? (
                <iframe
                  src={transcriptPdfUrl}
                  title="Provisional Results Transcript"
                  className="w-full h-full border-none rounded-2xl"
                />
              ) : (
                !loadingTranscriptPdf && (
                  <div className="flex-1 flex flex-col items-center justify-center p-12 text-center">
                    <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-400 mb-4 border border-slate-100">
                      <FileText size={32} />
                    </div>
                    <h4 className="text-lg font-bold text-slate-700">No Transcript Loaded</h4>
                    <p className="text-slate-400 text-xs mt-1 max-w-xs mx-auto font-medium leading-relaxed">
                      Select a semester from the dropdown above and click <strong>Load Transcript</strong> to preview the results in full screen.
                    </p>
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserManagement;
