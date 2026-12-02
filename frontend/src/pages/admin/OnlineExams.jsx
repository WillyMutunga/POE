import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';
import { 
  FileText, Plus, Trash2, Edit3, Users, ChevronRight, 
  Check, AlertCircle, X, HelpCircle, Save, CheckCircle2, Sparkles, Loader2, Printer, RotateCcw, ClipboardCheck, UserPlus
} from 'lucide-react';

const OnlineExams = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const preselectedCourseId = searchParams.get('course') || '';

  const [exams, setExams] = useState([]);
  const [courses, setCourses] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [units, setUnits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Form states
  const [showModal, setShowModal] = useState(false);
  const [editingExam, setEditingExam] = useState(null);
  const [examTitle, setExamTitle] = useState('');
  const [examClass, setExamClass] = useState('Computer Studies');
  const [examCourseId, setExamCourseId] = useState(preselectedCourseId);
  const [examSemesterId, setExamSemesterId] = useState('');
  const [examUnitId, setExamUnitId] = useState('');
  const [examDuration, setExamDuration] = useState(60);
  const [examPassMark, setExamPassMark] = useState(50);
  const [examAvailableFrom, setExamAvailableFrom] = useState('');
  const [examAvailableUntil, setExamAvailableUntil] = useState('');
  const [examShuffle, setExamShuffle] = useState(false);
  const [examReleaseResults, setExamReleaseResults] = useState(true);
  const [examActive, setExamActive] = useState(true);

  // Manual grading & import states
  const [importingStudents, setImportingStudents] = useState(false);
  const [reviewRecord, setReviewRecord] = useState(null);
  const [manualGradesDraft, setManualGradesDraft] = useState({});
  const [savingGrades, setSavingGrades] = useState(false);

  // AI Question Generator states
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiCount, setAiCount] = useState(5);
  const [aiDifficulty, setAiDifficulty] = useState('Intermediate');
  const [aiGenerating, setAiGenerating] = useState(false);
  
  // Questions states
  const [questions, setQuestions] = useState([]);
  
  // Attendance and Results states
  const [showAttendanceModal, setShowAttendanceModal] = useState(false);
  const [selectedExamForAttendance, setSelectedExamForAttendance] = useState(null);
  const [newRegNo, setNewRegNo] = useState('');
  const [attendanceList, setAttendanceList] = useState([]);
  const [loadingAttendance, setLoadingAttendance] = useState(false);

  useEffect(() => {
    fetchExams();
    fetchCourses();
  }, []);

  const fetchCourses = async () => {
    try {
      const url = user?.role === 'INSTRUCTOR' ? '/academic/short-courses/' : '/academic/courses/';
      const res = await api.get(url);
      setCourses(res.data || []);
    } catch (err) {
      console.error('Error fetching courses:', err);
    }
  };

  const fetchCourseChildren = async (courseId) => {
    if (!courseId) {
      setSemesters([]);
      setUnits([]);
      return;
    }
    try {
      const [semRes, unitRes] = await Promise.all([
        api.get(`/academic/semesters/?course=${courseId}`),
        api.get(`/academic/units/?course=${courseId}`)
      ]);
      setSemesters(semRes.data || []);
      setUnits(unitRes.data || []);
    } catch (err) {
      console.error('Error loading modules/units:', err);
    }
  };

  const fetchExams = async () => {
    setLoading(true);
    try {
      const response = await api.get('/academic/online-exams/');
      setExams(response.data);
    } catch (err) {
      console.error('Error fetching exams:', err);
      setError('Failed to load online exams.');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenCreateModal = () => {
    setEditingExam(null);
    setExamTitle('');
    setExamCourseId(preselectedCourseId);
    setExamSemesterId('');
    setExamUnitId('');
    if (preselectedCourseId) fetchCourseChildren(preselectedCourseId);
    else { setSemesters([]); setUnits([]); }
    const matchedCourse = courses.find(c => c.id.toString() === preselectedCourseId.toString());
    setExamClass(matchedCourse ? matchedCourse.name : 'Short Course');
    setExamDuration(60);
    setExamPassMark(50);
    setExamAvailableFrom('');
    setExamAvailableUntil('');
    setExamShuffle(false);
    setExamReleaseResults(true);
    setExamActive(true);
    setAiPrompt('');
    setQuestions([
      {
        question_text: '',
        question_type: 'multiple_choice',
        options: ['', '', '', ''],
        correct_option_index: 0,
        correct_answer_text: ''
      }
    ]);
    setShowModal(true);
  };

  const handleAiGenerate = async () => {
    if (!aiPrompt.trim()) {
      alert('Please enter a prompt describing the questions you want to generate.');
      return;
    }
    setAiGenerating(true);
    try {
      const res = await api.post('/academic/online-exams/ai-generate/', {
        prompt: aiPrompt.trim(),
        num_questions: parseInt(aiCount, 10) || 5,
        difficulty: aiDifficulty
      });
      const generated = (res.data?.questions || []).map(q => ({
        question_text: q.question || '',
        question_type: 'multiple_choice',
        options: Array.isArray(q.options) && q.options.length >= 2 ? q.options : ['', '', '', ''],
        correct_option_index: typeof q.correct_option_index === 'number' ? q.correct_option_index : 0,
        correct_answer_text: ''
      }));
      if (generated.length === 0) {
        alert('AI did not return any questions. Try refining your prompt.');
        return;
      }
      setQuestions(prev => {
        const hasOnlyBlank = prev.length === 1 && !prev[0].question_text.trim();
        return hasOnlyBlank ? generated : [...prev, ...generated];
      });
      setAiPrompt('');
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to generate questions with AI.');
    } finally {
      setAiGenerating(false);
    }
  };

  const handleOpenEditModal = (exam) => {
    setEditingExam(exam);
    setExamTitle(exam.title);
    const cid = exam.course ? String(exam.course) : '';
    setExamCourseId(cid);
    setExamSemesterId(exam.semester ? String(exam.semester) : '');
    setExamUnitId(exam.unit ? String(exam.unit) : '');
    fetchCourseChildren(cid);
    setExamClass(exam.class_name);
    setExamDuration(exam.duration_minutes);
    setExamPassMark(exam.pass_mark ?? 50);
    setExamAvailableFrom(exam.available_from ? String(exam.available_from).replace(' ', 'T').slice(0, 16) : '');
    setExamAvailableUntil(exam.available_until ? String(exam.available_until).replace(' ', 'T').slice(0, 16) : '');
    setExamShuffle(Boolean(exam.shuffle_questions));
    setExamReleaseResults(exam.release_results !== undefined ? Boolean(exam.release_results) : true);
    setExamActive(exam.is_active);
    setQuestions(exam.questions || []);
    setShowModal(true);
  };

  const handleAddQuestion = () => {
    setQuestions([
      ...questions,
      {
        question_text: '',
        question_type: 'multiple_choice',
        options: ['', ''],
        correct_option_index: 0,
        correct_answer_text: ''
      }
    ]);
  };

  const handleRemoveQuestion = (qIdx) => {
    setQuestions(questions.filter((_, idx) => idx !== qIdx));
  };

  const handleQuestionTextChange = (qIdx, val) => {
    const updated = [...questions];
    updated[qIdx].question_text = val;
    setQuestions(updated);
  };

  const handleAddOption = (qIdx) => {
    const updated = [...questions];
    updated[qIdx].options.push('');
    setQuestions(updated);
  };

  const handleRemoveOption = (qIdx, optIdx) => {
    const updated = [...questions];
    if (updated[qIdx].options.length <= 2) return; // min 2 options
    updated[qIdx].options = updated[qIdx].options.filter((_, idx) => idx !== optIdx);
    
    // adjust correct option index if it was removed or out of bounds
    if (updated[qIdx].correct_option_index >= updated[qIdx].options.length) {
      updated[qIdx].correct_option_index = 0;
    }
    setQuestions(updated);
  };

  const handleOptionTextChange = (qIdx, optIdx, val) => {
    const updated = [...questions];
    updated[qIdx].options[optIdx] = val;
    setQuestions(updated);
  };

  const handleCorrectOptionChange = (qIdx, optIdx) => {
    const updated = [...questions];
    updated[qIdx].correct_option_index = optIdx;
    setQuestions(updated);
  };

  const handleQuestionTypeChange = (qIdx, type) => {
    const updated = [...questions];
    updated[qIdx].question_type = type;
    if (type === 'text') {
      updated[qIdx].options = [];
      updated[qIdx].correct_option_index = 0;
      updated[qIdx].correct_answer_text = updated[qIdx].correct_answer_text || '';
    } else {
      updated[qIdx].options = updated[qIdx].options?.length ? updated[qIdx].options : ['', ''];
      updated[qIdx].correct_option_index = updated[qIdx].correct_option_index || 0;
      updated[qIdx].correct_answer_text = '';
    }
    setQuestions(updated);
  };

  const handleCorrectAnswerTextChange = (qIdx, val) => {
    const updated = [...questions];
    updated[qIdx].correct_answer_text = val;
    setQuestions(updated);
  };

  const handleSaveExam = async (e) => {
    e.preventDefault();
    if (!examTitle.trim()) {
      alert('Please provide an exam title.');
      return;
    }
    if (questions.length === 0) {
      alert('Please add at least one question.');
      return;
    }
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.question_text.trim()) {
        alert(`Please fill in the text for question #${i + 1}.`);
        return;
      }
      if (q.question_type === 'text') {
        if (!q.correct_answer_text || !q.correct_answer_text.trim()) {
          alert(`Please fill in the correct answer response for question #${i + 1}.`);
          return;
        }
      } else {
        if (!q.options || q.options.length < 2) {
          alert(`Please add at least 2 options for question #${i + 1}.`);
          return;
        }
        for (let j = 0; j < q.options.length; j++) {
          if (!q.options[j].trim()) {
            alert(`Option #${j + 1} for question #${i + 1} cannot be empty.`);
            return;
          }
        }
      }
    }

    const payload = {
      title: examTitle,
      class_name: examClass,
      course: examCourseId ? parseInt(examCourseId, 10) : null,
      semester: examSemesterId ? parseInt(examSemesterId, 10) : null,
      unit: examUnitId ? parseInt(examUnitId, 10) : null,
      duration_minutes: parseInt(examDuration),
      pass_mark: parseInt(examPassMark, 10) || 50,
      available_from: examAvailableFrom ? `${examAvailableFrom}:00` : null,
      available_until: examAvailableUntil ? `${examAvailableUntil}:00` : null,
      shuffle_questions: examShuffle,
      release_results: examReleaseResults,
      is_active: examActive,
      questions: questions
    };

    try {
      if (editingExam) {
        await api.put(`/academic/online-exams/${editingExam.id}/`, payload);
        setSuccess('Online exam updated successfully!');
      } else {
        await api.post('/academic/online-exams/', payload);
        setSuccess('Online exam created successfully!');
      }
      setShowModal(false);
      fetchExams();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error('Error saving exam:', err);
      alert('Failed to save online exam.');
    }
  };

  const handleDeleteExam = async (examId) => {
    if (window.confirm('Are you sure you want to delete this online exam? This will remove all student scores as well.')) {
      try {
        await api.delete(`/academic/online-exams/${examId}/`);
        setSuccess('Online exam deleted.');
        fetchExams();
        setTimeout(() => setSuccess(null), 3000);
      } catch (err) {
        console.error('Error deleting exam:', err);
        alert('Failed to delete online exam.');
      }
    }
  };

  // Attendance & Results management
  const handleOpenAttendanceModal = async (exam) => {
    setSelectedExamForAttendance(exam);
    setShowAttendanceModal(true);
    setNewRegNo('');
    fetchAttendanceList(exam.id);
  };

  const fetchAttendanceList = async (examId) => {
    setLoadingAttendance(true);
    try {
      const response = await api.get(`/academic/online-exams/${examId}/attendance/`);
      setAttendanceList(response.data);
    } catch (err) {
      console.error('Error loading attendance list:', err);
    } finally {
      setLoadingAttendance(false);
    }
  };

  const handleAddStudent = async (e) => {
    e.preventDefault();
    if (!newRegNo.trim()) return;

    try {
      await api.post(`/academic/online-exams/${selectedExamForAttendance.id}/attendance/`, {
        registration_numbers: [newRegNo.trim()]
      });
      setNewRegNo('');
      fetchAttendanceList(selectedExamForAttendance.id);
    } catch (err) {
      console.error('Error adding student:', err);
      alert('Failed to add student to exam list.');
    }
  };

  const handleRemoveStudent = async (regNo) => {
    if (window.confirm(`Remove ${regNo} from this exam?`)) {
      try {
        await api.delete(`/academic/online-exams/${selectedExamForAttendance.id}/remove-attendance/?student_reg_no=${encodeURIComponent(regNo)}`);
        fetchAttendanceList(selectedExamForAttendance.id);
      } catch (err) {
        console.error('Error removing student:', err);
      }
    }
  };

  const handleImportStudents = async () => {
    if (!selectedExamForAttendance) return;
    setImportingStudents(true);
    try {
      const res = await api.post(`/academic/online-exams/${selectedExamForAttendance.id}/import-students/`);
      alert(`Imported ${res.data?.added_count ?? 0} new student(s) (out of ${res.data?.total_matched ?? 0} enrolled).`);
      fetchAttendanceList(selectedExamForAttendance.id);
      fetchExams();
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to import students.');
    } finally {
      setImportingStudents(false);
    }
  };

  const handleResetAttempt = async (record) => {
    if (!window.confirm(`Allow ${record.student_name || record.student_reg_no} to retake this exam? Their current attempt will be reset.`)) return;
    try {
      await api.post(`/academic/online-exams/${selectedExamForAttendance.id}/reset-attempt/`, {
        attendance_id: record.id
      });
      fetchAttendanceList(selectedExamForAttendance.id);
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to reset student attempt.');
    }
  };

  const handleOpenReviewModal = (record) => {
    const qs = Array.isArray(selectedExamForAttendance?.questions) ? selectedExamForAttendance.questions : [];
    const answers = record.answers && typeof record.answers === 'object' ? record.answers : {};
    const existingManual = record.manual_grades && typeof record.manual_grades === 'object' ? record.manual_grades : {};
    const draft = {};
    qs.forEach((q, idx) => {
      const key = String(idx);
      if (key in existingManual) {
        draft[key] = Boolean(existingManual[key]);
      } else {
        const rawAns = answers[key] ?? answers[idx] ?? null;
        if ((q.question_type || 'multiple_choice') === 'text') {
          const expected = String(q.correct_answer_text || '').trim().toLowerCase();
          const given = String(rawAns ?? '').trim().toLowerCase();
          draft[key] = expected !== '' && given === expected;
        } else {
          const cIdx = typeof q.correct_option_index === 'number' ? q.correct_option_index : -1;
          draft[key] = rawAns !== null && rawAns !== '' && parseInt(rawAns, 10) === cIdx;
        }
      }
    });
    setManualGradesDraft(draft);
    setReviewRecord(record);
  };

  const handleSaveManualGrades = async () => {
    if (!reviewRecord || !selectedExamForAttendance) return;
    setSavingGrades(true);
    try {
      await api.post(`/academic/online-exams/${selectedExamForAttendance.id}/grade-submission/`, {
        attendance_id: reviewRecord.id,
        manual_grades: manualGradesDraft
      });
      setReviewRecord(null);
      fetchAttendanceList(selectedExamForAttendance.id);
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to save grades.');
    } finally {
      setSavingGrades(false);
    }
  };

  const escapeHtml = (str) => String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const openInstitutionalPrint = (title, bodyHtml) => {
    const win = window.open('', '_blank', 'width=960,height=1050');
    if (!win) {
      alert('Please allow pop-ups in your browser to print or download the PDF.');
      return;
    }
    const logoUrl = `${window.location.origin}/logo.png`;
    win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A4; margin: 16mm 15mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; margin: 0; padding: 20px; background: #fff; font-size: 12px; line-height: 1.5; }
    .toolbar { display: flex; justify-content: flex-end; gap: 10px; margin-bottom: 16px; }
    .btn-print { background: #0000FE; color: #fff; border: none; padding: 10px 20px; border-radius: 8px; font-weight: 700; cursor: pointer; font-size: 12px; }
    .btn-close { background: #f1f5f9; color: #475569; border: none; padding: 10px 16px; border-radius: 8px; font-weight: 700; cursor: pointer; font-size: 12px; }
    .header { display: flex; align-items: center; gap: 16px; border-bottom: 3px double #0000FE; padding-bottom: 12px; margin-bottom: 16px; }
    .header img { width: 64px; height: 64px; object-fit: contain; }
    .header-text h1 { margin: 0; font-size: 18px; color: #0000FE; letter-spacing: 0.5px; text-transform: uppercase; }
    .header-text p { margin: 2px 0 0; font-size: 11px; color: #475569; font-weight: 600; }
    .doc-title { text-align: center; background: #f8fafc; border: 1px solid #cbd5e1; padding: 8px 12px; border-radius: 6px; margin-bottom: 14px; }
    .doc-title h2 { margin: 0; font-size: 15px; text-transform: uppercase; letter-spacing: 0.6px; color: #0f172a; }
    .meta-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px 16px; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 14px; margin-bottom: 16px; background: #fcfcfd; }
    .meta-item strong { color: #475569; font-size: 10px; text-transform: uppercase; display: block; }
    .meta-item span { font-weight: 700; color: #0f172a; font-size: 12px; }
    .q-block { margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px dashed #e2e8f0; page-break-inside: avoid; }
    .q-title { font-weight: 700; margin-bottom: 6px; color: #0f172a; }
    .opt-list { list-style: none; padding-left: 14px; margin: 4px 0; }
    .opt-list li { margin-bottom: 3px; }
    .opt-correct { color: #047857; font-weight: 700; }
    .write-lines { border-bottom: 1px solid #94a3b8; height: 22px; margin-top: 6px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11px; }
    th, td { border: 1px solid #cbd5e1; padding: 7px 9px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-size: 10px; text-transform: uppercase; color: #334155; }
    .badge-pass { color: #047857; font-weight: 800; }
    .badge-fail { color: #dc2626; font-weight: 800; }
    .sig-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 32px; page-break-inside: avoid; }
    .sig-box { border-top: 1px solid #475569; padding-top: 6px; text-align: center; font-size: 10px; font-weight: 700; color: #475569; text-transform: uppercase; }
    .footer-note { margin-top: 18px; font-size: 10px; color: #64748b; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 8px; }
    @media print {
      .toolbar { display: none !important; }
      body { padding: 0; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <button class="btn-close" onclick="window.close()">Close</button>
    <button class="btn-print" onclick="window.print()">Print / Save as PDF</button>
  </div>
  <div class="header">
    <img src="${logoUrl}" alt="Logo" onerror="this.style.display='none'" />
    <div class="header-text">
      <h1>HEADWAY COLLEGE OF PROFESSIONAL STUDIES</h1>
      <p>Learning for Global Relevance &bull; Official Academic &amp; Examination Registry</p>
    </div>
  </div>
  ${bodyHtml}
  <div class="footer-note">Generated on ${escapeHtml(new Date().toLocaleString())} &bull; Official Institutional Record for Physical Filing</div>
</body>
</html>`);
    win.document.close();
  };

  const handlePrintExamPaper = (exam, withAnswerKey = false) => {
    const qs = Array.isArray(exam.questions) ? exam.questions : [];
    const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    const questionsHtml = qs.map((q, idx) => {
      const qText = escapeHtml(q.question_text || q.question || '');
      if ((q.question_type || 'multiple_choice') === 'text') {
        const ansHtml = withAnswerKey
          ? `<div style="margin-top:6px;color:#047857;font-weight:700;">Expected Answer: ${escapeHtml(q.correct_answer_text || 'N/A')}</div>`
          : `<div class="write-lines"></div><div class="write-lines"></div>`;
        return `<div class="q-block"><div class="q-title">${idx + 1}. ${qText}</div>${ansHtml}</div>`;
      }
      const opts = Array.isArray(q.options) ? q.options : [];
      const correctIdx = typeof q.correct_option_index === 'number' ? q.correct_option_index : -1;
      const optsHtml = opts.map((opt, oIdx) => {
        const isCorrect = withAnswerKey && oIdx === correctIdx;
        return `<li class="${isCorrect ? 'opt-correct' : ''}">${letters[oIdx] || (oIdx + 1)}. ${escapeHtml(opt)}${isCorrect ? ' &#10003; (Correct)' : ''}</li>`;
      }).join('');
      return `<div class="q-block"><div class="q-title">${idx + 1}. ${qText}</div><ul class="opt-list">${optsHtml}</ul></div>`;
    }).join('');

    const bodyHtml = `
      <div class="doc-title"><h2>${escapeHtml(exam.title)} ${withAnswerKey ? '— MARKING SCHEME / ANSWER KEY' : '— EXAMINATION PAPER'}</h2></div>
      <div class="meta-grid">
        <div class="meta-item"><strong>Course / Class</strong><span>${escapeHtml(exam.course_name || exam.class_name || 'General')}</span></div>
        <div class="meta-item"><strong>Module / Unit</strong><span>${escapeHtml([exam.semester_name, exam.unit_code ? `${exam.unit_code} - ${exam.unit_name}` : exam.unit_name].filter(Boolean).join(' / ') || 'General Assessment')}</span></div>
        <div class="meta-item"><strong>Duration</strong><span>${escapeHtml(exam.duration_minutes)} Minutes</span></div>
        <div class="meta-item"><strong>Total Questions</strong><span>${qs.length}</span></div>
        ${!withAnswerKey ? `
        <div class="meta-item"><strong>Candidate Full Name</strong><span>____________________________________</span></div>
        <div class="meta-item"><strong>Registration Number</strong><span>____________________________________</span></div>` : ''}
      </div>
      <p style="font-size:11px;color:#475569;margin-bottom:14px;"><strong>Instructions:</strong> Answer all questions clearly. Total marks: ${qs.length}.</p>
      ${questionsHtml || '<p>No questions recorded for this examination.</p>'}
      <div class="sig-row">
        <div class="sig-box">Examiner / Instructor Signature &amp; Date</div>
        <div class="sig-box">Head of Department / Supervisor</div>
        <div class="sig-box">Official College Stamp</div>
      </div>
    `;
    openInstitutionalPrint(`${exam.title} - ${withAnswerKey ? 'Answer Key' : 'Exam Paper'}`, bodyHtml);
  };

  const handlePrintStudentTranscript = (exam, record) => {
    const qs = Array.isArray(exam.questions) ? exam.questions : [];
    const answers = record.answers && typeof record.answers === 'object' ? record.answers : {};
    const manualGrades = record.manual_grades && typeof record.manual_grades === 'object' ? record.manual_grades : {};
    const passMark = Number(exam.pass_mark ?? 50);
    let correctCount = 0;

    const rowsHtml = qs.map((q, idx) => {
      const qText = escapeHtml(q.question_text || q.question || '');
      const rawAns = answers[String(idx)] ?? answers[idx] ?? null;
      let yourAns = 'Not answered';
      let correctAns = '';
      let isCorrect = false;

      if ((q.question_type || 'multiple_choice') === 'text') {
        correctAns = String(q.correct_answer_text || '');
        yourAns = rawAns !== null && String(rawAns).trim() !== '' ? String(rawAns) : 'Not answered';
        isCorrect = String(idx) in manualGrades
          ? Boolean(manualGrades[String(idx)])
          : (correctAns.trim() !== '' && yourAns.trim().toLowerCase() === correctAns.trim().toLowerCase());
      } else {
        const opts = Array.isArray(q.options) ? q.options : [];
        const cIdx = typeof q.correct_option_index === 'number' ? q.correct_option_index : -1;
        correctAns = opts[cIdx] ?? '';
        if (rawAns !== null && rawAns !== '') {
          const gIdx = parseInt(rawAns, 10);
          yourAns = opts[gIdx] ?? 'Not answered';
          isCorrect = String(idx) in manualGrades ? Boolean(manualGrades[String(idx)]) : (gIdx === cIdx);
        } else if (String(idx) in manualGrades) {
          isCorrect = Boolean(manualGrades[String(idx)]);
        }
      }
      if (isCorrect) correctCount++;

      return `
        <tr>
          <td style="text-align:center;font-weight:700;">${idx + 1}</td>
          <td>${qText}</td>
          <td>${escapeHtml(yourAns)}</td>
          <td>${escapeHtml(correctAns)}</td>
          <td class="${isCorrect ? 'badge-pass' : 'badge-fail'}" style="text-align:center;">${isCorrect ? '&#10003; Correct' : '&#10007; Missed'}</td>
        </tr>
      `;
    }).join('');

    const scoreVal = record.score !== null && record.score !== undefined ? Number(record.score) : 0;
    const statusLabel = scoreVal >= passMark ? 'PASS' : 'FAIL';

    const bodyHtml = `
      <div class="doc-title"><h2>OFFICIAL MARKED EXAMINATION TRANSCRIPT</h2></div>
      <div class="meta-grid">
        <div class="meta-item"><strong>Candidate Name</strong><span>${escapeHtml(record.student_name || record.student_reg_no)}</span></div>
        <div class="meta-item"><strong>Registration No / Email</strong><span>${escapeHtml(record.registration_number || record.student_reg_no)}</span></div>
        <div class="meta-item"><strong>Course / Program</strong><span>${escapeHtml(exam.course_name || exam.class_name || 'General')}</span></div>
        <div class="meta-item"><strong>Module / Unit</strong><span>${escapeHtml([exam.semester_name, exam.unit_code ? `${exam.unit_code} - ${exam.unit_name}` : exam.unit_name].filter(Boolean).join(' / ') || 'General Assessment')}</span></div>
        <div class="meta-item"><strong>Examination Title</strong><span>${escapeHtml(exam.title)}</span></div>
        <div class="meta-item"><strong>Submitted On</strong><span>${escapeHtml(record.submitted_at ? new Date(record.submitted_at).toLocaleString() : 'N/A')}</span></div>
        <div class="meta-item"><strong>Score &amp; Marks</strong><span>${scoreVal.toFixed(1)}% (${correctCount} / ${qs.length})</span></div>
        <div class="meta-item"><strong>Final Result (Pass: ${passMark}%)</strong><span class="${scoreVal >= passMark ? 'badge-pass' : 'badge-fail'}">${statusLabel}</span></div>
      </div>
      <table>
        <thead>
          <tr>
            <th style="width:36px;text-align:center;">#</th>
            <th>Question</th>
            <th>Candidate Answer</th>
            <th>Correct Answer</th>
            <th style="width:90px;text-align:center;">Remark</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <div class="sig-row">
        <div class="sig-box">Examiner / Instructor</div>
        <div class="sig-box">Academic Registrar / Principal</div>
        <div class="sig-box">Official College Seal</div>
      </div>
    `;
    openInstitutionalPrint(`Transcript - ${record.student_name || record.student_reg_no}`, bodyHtml);
  };

  const handlePrintRosterSheet = (exam, list) => {
    const rowsHtml = list.map((r, i) => {
      const scoreText = r.has_submitted && r.score !== null ? `${Number(r.score).toFixed(1)}%` : '-';
      const remark = r.has_submitted && r.score !== null ? (Number(r.score) >= 50 ? 'PASS' : 'FAIL') : (r.has_started ? 'IN PROGRESS' : 'PENDING');
      return `
        <tr>
          <td style="text-align:center;">${i + 1}</td>
          <td>${escapeHtml(r.student_name || r.student_reg_no)}</td>
          <td>${escapeHtml(r.registration_number || r.student_reg_no)}</td>
          <td style="text-align:center;">${r.has_submitted ? 'Submitted' : (r.has_started ? 'In Progress' : 'Not Started')}</td>
          <td style="text-align:center;font-weight:700;">${scoreText}</td>
          <td style="text-align:center;" class="${r.has_submitted && Number(r.score) >= 50 ? 'badge-pass' : (r.has_submitted ? 'badge-fail' : '')}">${remark}</td>
        </tr>
      `;
    }).join('');

    const bodyHtml = `
      <div class="doc-title"><h2>EXAMINATION ATTENDANCE &amp; MARKSHEET</h2></div>
      <div class="meta-grid">
        <div class="meta-item"><strong>Examination Title</strong><span>${escapeHtml(exam.title)}</span></div>
        <div class="meta-item"><strong>Course / Class</strong><span>${escapeHtml(exam.course_name || exam.class_name || 'General')}</span></div>
        <div class="meta-item"><strong>Module / Unit</strong><span>${escapeHtml([exam.semester_name, exam.unit_code ? `${exam.unit_code} - ${exam.unit_name}` : exam.unit_name].filter(Boolean).join(' / ') || 'General Assessment')}</span></div>
        <div class="meta-item"><strong>Total Candidates</strong><span>${list.length}</span></div>
      </div>
      <table>
        <thead>
          <tr>
            <th style="width:36px;text-align:center;">#</th>
            <th>Candidate Name</th>
            <th>Reg No / Email</th>
            <th style="text-align:center;">Status</th>
            <th style="text-align:center;">Score</th>
            <th style="text-align:center;">Grade</th>
          </tr>
        </thead>
        <tbody>${rowsHtml || '<tr><td colspan="6" style="text-align:center;">No candidates recorded.</td></tr>'}</tbody>
      </table>
      <div class="sig-row">
        <div class="sig-box">Examiner / Instructor</div>
        <div class="sig-box">Academic Registrar</div>
        <div class="sig-box">Official College Stamp</div>
      </div>
    `;
    openInstitutionalPrint(`Marksheet - ${exam.title}`, bodyHtml);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-20">
      <div className="flex justify-between items-end">
        <div>
          <h1 className="text-3xl font-black text-slate-800 tracking-tight">Online Exams</h1>
          <p className="text-slate-500 font-medium">Create interactive online assessments and track student scores.</p>
        </div>
        <button
          onClick={handleOpenCreateModal}
          className="flex items-center gap-2 px-5 py-3.5 bg-[#0000FE] text-white font-black rounded-xl shadow-lg hover:bg-blue-700 text-xs uppercase tracking-wider transition-all"
        >
          <Plus size={16} />
          Create Online Exam
        </button>
      </div>

      {success && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-4 rounded-xl flex items-center gap-3 font-bold text-sm">
          <CheckCircle2 size={18} className="text-emerald-500" />
          {success}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center h-[30vh]">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-[#0000FE]"></div>
        </div>
      ) : exams.length === 0 ? (
        <div className="bg-white rounded-[32px] p-20 text-center border border-slate-100 shadow-sm">
          <FileText className="mx-auto text-slate-200 mb-6" size={64} />
          <h3 className="text-2xl font-bold text-slate-800">No Online Exams Created</h3>
          <p className="text-slate-400 mt-2 max-w-md mx-auto font-medium">
            Create online assessments, define questions, and assign them directly to students using registration numbers.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {exams.map((exam) => (
            <div key={exam.id} className="bg-white rounded-[32px] border border-slate-100 p-6 shadow-sm flex flex-col justify-between hover:shadow-md transition-all duration-300">
              <div className="space-y-4">
                <div className="flex justify-between items-start">
                  <span className="px-3 py-1 bg-blue-50 text-blue-600 rounded-full text-[10px] font-black uppercase tracking-wider">
                    {exam.class_name}
                  </span>
                  <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${exam.is_active ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-400'}`}>
                    {exam.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-800 line-clamp-1">{exam.title}</h3>
                  {(exam.semester_name || exam.unit_name) && (
                    <p className="text-blue-600 text-[11px] font-bold mt-1 line-clamp-1">
                      {[exam.semester_name, exam.unit_code ? `${exam.unit_code}: ${exam.unit_name}` : exam.unit_name].filter(Boolean).join(' • ')}
                    </p>
                  )}
                  <p className="text-slate-400 text-xs font-bold mt-1">Duration: {exam.duration_minutes} Minutes</p>
                  <p className="text-slate-400 text-xs font-bold mt-0.5">Questions: {exam.questions?.length || 0}</p>
                </div>
              </div>

              <div className="mt-8 pt-4 border-t border-slate-50 flex justify-between items-center gap-2">
                <button
                  onClick={() => handleOpenAttendanceModal(exam)}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2.5 bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-800 font-bold text-xs rounded-xl transition-all"
                >
                  <Users size={14} />
                  <span>Attendance ({exam.attendance_count || 0})</span>
                </button>

                <div className="flex gap-1.5">
                  <button
                    onClick={() => handlePrintExamPaper(exam, false)}
                    className="p-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-xl transition-all"
                    title="Print / Download Exam Paper"
                  >
                    <Printer size={14} />
                  </button>
                  <button
                    onClick={() => handlePrintExamPaper(exam, true)}
                    className="p-2.5 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-xl transition-all text-[10px] font-black"
                    title="Print Marking Scheme / Answer Key"
                  >
                    KEY
                  </button>
                  <button
                    onClick={() => handleOpenEditModal(exam)}
                    className="p-2.5 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-xl transition-all"
                    title="Edit Exam"
                  >
                    <Edit3 size={14} />
                  </button>
                  <button
                    onClick={() => handleDeleteExam(exam.id)}
                    className="p-2.5 bg-red-50 hover:bg-red-100 text-red-500 rounded-xl transition-all"
                    title="Delete Exam"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Online Exam Creation/Edit Modal */}
      {showModal && createPortal(
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-[32px] w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-8 border-b border-slate-100 flex justify-between items-center sticky top-0 bg-white z-10">
              <div>
                <h2 className="text-2xl font-black text-slate-800 tracking-tight">
                  {editingExam ? 'Edit Online Exam' : 'Create Online Exam'}
                </h2>
                <p className="text-slate-500 text-xs font-bold mt-1">Configure questions, link a short course, or generate questions with AI.</p>
              </div>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 font-bold cursor-pointer">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveExam} className="flex-1 overflow-y-auto p-8 space-y-8">
              {/* Core Details */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Exam Title</label>
                  <input
                    type="text"
                    required
                    value={examTitle}
                    onChange={(e) => setExamTitle(e.target.value)}
                    placeholder="e.g. Excel Short Course Exam"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Target Course / Short Course</label>
                  <select
                    value={examCourseId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setExamCourseId(val);
                      setExamSemesterId('');
                      setExamUnitId('');
                      fetchCourseChildren(val);
                      const cObj = courses.find(c => c.id.toString() === val.toString());
                      if (cObj) setExamClass(cObj.name);
                    }}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold text-slate-700"
                  >
                    <option value="">General / Custom Class</option>
                    {courses.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Module / Semester (Optional)</label>
                  <select
                    value={examSemesterId}
                    onChange={(e) => {
                      setExamSemesterId(e.target.value);
                      setExamUnitId('');
                    }}
                    disabled={!examCourseId || semesters.length === 0}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold text-slate-700 disabled:opacity-50"
                  >
                    <option value="">All Modules / Course-Wide</option>
                    {semesters.map(s => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Specific Unit (Optional)</label>
                  <select
                    value={examUnitId}
                    onChange={(e) => setExamUnitId(e.target.value)}
                    disabled={!examCourseId || units.length === 0}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold text-slate-700 disabled:opacity-50"
                  >
                    <option value="">All Units</option>
                    {units
                      .filter(u => !examSemesterId || String(u.semester_id) === String(examSemesterId))
                      .map(u => (
                        <option key={u.id} value={u.id}>{u.code ? `${u.code} - ` : ''}{u.name}</option>
                      ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Class Label</label>
                  <input
                    type="text"
                    required
                    value={examClass}
                    onChange={(e) => setExamClass(e.target.value)}
                    placeholder="e.g. Short Course"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Duration (Minutes)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={examDuration}
                    onChange={(e) => setExamDuration(e.target.value)}
                    placeholder="60"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Pass Mark (%)</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    required
                    value={examPassMark}
                    onChange={(e) => setExamPassMark(e.target.value)}
                    placeholder="50"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Opens At (Optional)</label>
                  <input
                    type="datetime-local"
                    value={examAvailableFrom}
                    onChange={(e) => setExamAvailableFrom(e.target.value)}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold text-xs"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Closes At (Optional)</label>
                  <input
                    type="datetime-local"
                    value={examAvailableUntil}
                    onChange={(e) => setExamAvailableUntil(e.target.value)}
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold text-xs"
                  />
                </div>
              </div>

              {/* Delivery & Integrity Options */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-100 cursor-pointer">
                  <div>
                    <span className="text-xs font-black text-slate-700 uppercase tracking-wider">Shuffle Question Order</span>
                    <p className="text-[10px] text-slate-400 font-bold">Randomize question order for each student.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={examShuffle}
                    onChange={(e) => setExamShuffle(e.target.checked)}
                    className="w-5 h-5 accent-[#0000FE] rounded"
                  />
                </label>
                <label className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-100 cursor-pointer">
                  <div>
                    <span className="text-xs font-black text-slate-700 uppercase tracking-wider">Release Results Immediately</span>
                    <p className="text-[10px] text-slate-400 font-bold">Uncheck if you want to review written answers first.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={examReleaseResults}
                    onChange={(e) => setExamReleaseResults(e.target.checked)}
                    className="w-5 h-5 accent-[#0000FE] rounded"
                  />
                </label>
              </div>

              {/* AI Question Generator */}
              <div className="bg-gradient-to-br from-blue-50 to-indigo-50/60 p-6 rounded-2xl border border-blue-100 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 bg-[#0000FE] text-white rounded-xl flex items-center justify-center shadow-sm">
                      <Sparkles size={18} />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-slate-800">AI Question Generator</h3>
                      <p className="text-[11px] font-bold text-slate-500">Describe the topic and difficulty — AI will draft multiple-choice questions for you.</p>
                    </div>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="e.g., Generate practical questions on Microsoft Excel SUM, IF, VLOOKUP formulas and chart types for short course students..."
                  className="w-full px-4 py-3 bg-white border border-blue-100 rounded-xl text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-[#0000FE]/20 resize-none"
                />
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={aiCount}
                    onChange={(e) => setAiCount(e.target.value)}
                    className="px-3 py-2.5 bg-white border border-blue-100 rounded-xl text-xs font-bold text-slate-700 outline-none"
                  >
                    <option value={5}>5 Questions</option>
                    <option value={10}>10 Questions</option>
                    <option value={15}>15 Questions</option>
                    <option value={20}>20 Questions</option>
                  </select>
                  <select
                    value={aiDifficulty}
                    onChange={(e) => setAiDifficulty(e.target.value)}
                    className="px-3 py-2.5 bg-white border border-blue-100 rounded-xl text-xs font-bold text-slate-700 outline-none"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                  <button
                    type="button"
                    disabled={aiGenerating}
                    onClick={handleAiGenerate}
                    className="ml-auto px-5 py-2.5 bg-[#0000FE] hover:bg-blue-700 text-white font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    {aiGenerating ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
                    {aiGenerating ? 'Generating...' : 'Generate with AI'}
                  </button>
                </div>
              </div>

              <div className="flex justify-between items-center bg-slate-50 p-4 rounded-2xl border border-slate-100">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black text-slate-700 uppercase tracking-wider">Active Status</span>
                  <p className="text-[10px] text-slate-400 font-bold">Inactive exams cannot be started by trainees.</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={examActive} 
                    onChange={(e) => setExamActive(e.target.checked)} 
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0000FE]"></div>
                </label>
              </div>

              {/* Questions Section */}
              <div className="space-y-6">
                <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                  <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider">Exam Questions ({questions.length})</h3>
                  <button
                    type="button"
                    onClick={handleAddQuestion}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-600 font-black text-xs uppercase tracking-wider rounded-lg transition-all"
                  >
                    <Plus size={14} />
                    Add Question
                  </button>
                </div>

                <div className="space-y-8">
                  {questions.map((q, qIdx) => (
                    <div key={qIdx} className="p-6 bg-slate-50/50 border border-slate-100 rounded-2xl space-y-5 relative">
                      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                        <div className="flex items-center gap-3">
                          <span className="w-8 h-8 rounded-full bg-[#0000FE] text-white flex items-center justify-center font-black text-xs shrink-0">
                            {qIdx + 1}
                          </span>
                          <div className="flex items-center gap-2 bg-white border border-slate-100 rounded-xl px-3 py-1.5 shadow-xs">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Style</span>
                            <select
                              value={q.question_type || 'multiple_choice'}
                              onChange={(e) => handleQuestionTypeChange(qIdx, e.target.value)}
                              className="bg-transparent font-bold text-xs text-slate-700 focus:outline-none cursor-pointer"
                            >
                              <option value="multiple_choice">Multiple Choice</option>
                              <option value="text">Written response (Text)</option>
                            </select>
                          </div>
                        </div>

                        {questions.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveQuestion(qIdx)}
                            className="p-2 text-red-500 hover:bg-red-50 rounded-xl transition-all"
                            title="Remove Question"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>

                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Question Text</label>
                        <textarea
                          required
                          rows="2"
                          value={q.question_text}
                          onChange={(e) => handleQuestionTextChange(qIdx, e.target.value)}
                          placeholder="Type the question details..."
                          className="w-full px-4 py-3 bg-white border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold text-slate-700"
                        />
                      </div>

                      {/* Options or Text Correct Response Section */}
                      {q.question_type === 'text' ? (
                        <div className="pl-12 space-y-2">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Correct Response (Case Insensitive)</label>
                          <input
                            type="text"
                            required
                            value={q.correct_answer_text || ''}
                            onChange={(e) => handleCorrectAnswerTextChange(qIdx, e.target.value)}
                            placeholder="Type the expected correct response text..."
                            className="w-full px-4 py-3 bg-white border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold text-xs"
                          />
                        </div>
                      ) : (
                        <div className="pl-12 space-y-3">
                          <div className="flex justify-between items-center">
                            <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Options & Correct Answer</label>
                            <button
                              type="button"
                              onClick={() => handleAddOption(qIdx)}
                              className="text-[10px] font-black text-[#0000FE] uppercase tracking-wider hover:underline"
                            >
                              + Add Option
                            </button>
                          </div>

                          <div className="space-y-2.5">
                            {(q.options || []).map((opt, optIdx) => (
                              <div key={optIdx} className="flex items-center gap-3">
                                {/* Radio for correct answer */}
                                <label className="flex items-center justify-center cursor-pointer shrink-0" title="Mark as correct answer">
                                  <input
                                    type="radio"
                                    name={`correct_${qIdx}`}
                                    checked={q.correct_option_index === optIdx}
                                    onChange={() => handleCorrectOptionChange(qIdx, optIdx)}
                                    className="sr-only"
                                  />
                                  <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all ${
                                    q.correct_option_index === optIdx 
                                      ? 'bg-[#0000FE] border-[#0000FE] text-white scale-110' 
                                      : 'border-slate-300 hover:border-slate-400 bg-white'
                                  }`}>
                                    {q.correct_option_index === optIdx && <Check size={12} strokeWidth={3} />}
                                  </div>
                                </label>

                                <input
                                  type="text"
                                  required
                                  value={opt}
                                  onChange={(e) => handleOptionTextChange(qIdx, optIdx, e.target.value)}
                                  placeholder={`Option ${optIdx + 1}`}
                                  className="flex-1 px-4 py-2.5 bg-white border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold text-xs"
                                />

                                {(q.options || []).length > 2 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveOption(qIdx, optIdx)}
                                    className="text-slate-400 hover:text-red-500 transition-all p-1"
                                  >
                                    <X size={14} />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Submit footer */}
              <div className="pt-6 border-t border-slate-100 flex gap-4 sticky bottom-0 bg-white z-10">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 px-6 py-4 bg-slate-50 text-slate-500 font-black rounded-2xl hover:bg-slate-100 uppercase tracking-widest text-xs transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 flex items-center justify-center gap-2 px-6 py-4 bg-[#0000FE] text-white font-black rounded-2xl shadow-lg hover:bg-blue-700 uppercase tracking-widest text-xs transition-all"
                >
                  <Save size={16} />
                  Save Online Exam
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Attendance & Results Modal */}
      {showAttendanceModal && selectedExamForAttendance && createPortal(
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-[32px] w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-8 border-b border-slate-100 flex justify-between items-center sticky top-0 bg-white z-10 gap-4">
              <div>
                <h2 className="text-2xl font-black text-slate-800 tracking-tight">Attendance &amp; Results</h2>
                <p className="text-slate-500 text-xs font-bold mt-1">Manage exam roster &amp; print transcripts for: {selectedExamForAttendance.title}</p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handlePrintRosterSheet(selectedExamForAttendance, attendanceList)}
                  className="flex items-center gap-1.5 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-black rounded-xl text-xs uppercase tracking-wider transition-all"
                >
                  <Printer size={14} />
                  Print Marksheet
                </button>
                <button onClick={() => setShowAttendanceModal(false)} className="text-slate-400 hover:text-slate-600 font-bold">
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Left Column: Add Student */}
              <div className="space-y-6">
                <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider">Add Student to Roster</h3>
                {(selectedExamForAttendance.course || selectedExamForAttendance.unit) && (
                  <button
                    type="button"
                    disabled={importingStudents}
                    onClick={handleImportStudents}
                    className="w-full py-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-black rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                  >
                    {importingStudents ? <Loader2 size={14} className="animate-spin" /> : <UserPlus size={14} />}
                    {importingStudents ? 'Importing...' : 'Import Course / Unit Students'}
                  </button>
                )}
                <form onSubmit={handleAddStudent} className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Registration Number or Email</label>
                    <input
                      type="text"
                      required
                      value={newRegNo}
                      onChange={(e) => setNewRegNo(e.target.value)}
                      placeholder="e.g. STU/001/2024 or student@example.com"
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-100 rounded-xl focus:ring-2 focus:ring-primary-500/20 outline-none font-bold"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-3.5 bg-[#0000FE] hover:bg-blue-700 text-white font-black rounded-xl text-xs uppercase tracking-wider shadow transition-all"
                  >
                    Add student
                  </button>
                </form>
                
                <div className="p-4 bg-blue-50 border border-blue-100 rounded-2xl space-y-2">
                  <h4 className="text-xs font-black text-blue-800 uppercase tracking-wider flex items-center gap-1.5">
                    <HelpCircle size={14} /> How it works
                  </h4>
                  <p className="text-[10px] text-blue-600 leading-relaxed font-medium">
                    Enter a student's registration number or email address (or separate multiple with commas).
                    As soon as the exam is active, it will appear immediately on that user's dashboard so they can start the exam.
                  </p>
                </div>
              </div>

              {/* Right Columns: Roster & Results */}
              <div className="lg:col-span-2 space-y-6">
                <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider">Student Roster & Scores ({attendanceList.length})</h3>
                
                {loadingAttendance ? (
                  <div className="flex items-center justify-center py-10">
                    <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-[#0000FE]"></div>
                  </div>
                ) : attendanceList.length === 0 ? (
                  <div className="p-8 text-center bg-slate-50 rounded-2xl border border-slate-100">
                    <p className="text-slate-400 font-bold text-xs italic">No students added to the attendance list yet.</p>
                  </div>
                ) : (
                  <div className="border border-slate-100 rounded-2xl overflow-hidden shadow-sm">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-black uppercase text-slate-400">
                          <th className="px-6 py-4">Student Reg No</th>
                          <th className="px-6 py-4">Status</th>
                          <th className="px-6 py-4 text-center">Score</th>
                          <th className="px-6 py-4"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50 text-xs">
                        {attendanceList.map((record) => (
                          <tr key={record.id} className="hover:bg-slate-50/50 transition-colors">
                            <td className="px-6 py-4 font-mono font-bold text-slate-700">
                              {record.student_reg_no}
                            </td>
                            <td className="px-6 py-4 font-bold">
                              {record.has_submitted ? (
                                <span className="text-green-600 flex items-center gap-1">
                                  <Check size={12} strokeWidth={3} /> Submitted
                                </span>
                              ) : record.has_started ? (
                                <span className="text-amber-500 animate-pulse">
                                  In Progress
                                </span>
                              ) : (
                                <span className="text-slate-400">
                                  Not Started
                                </span>
                              )}
                            </td>
                            <td className="px-6 py-4 text-center font-black text-sm">
                              {record.has_submitted && record.score !== null ? (
                                <span className={record.score >= 50 ? 'text-green-600' : 'text-red-500'}>
                                  {record.score.toFixed(1)}%
                                </span>
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>
                            <td className="px-6 py-4 text-right flex items-center justify-end gap-1.5 flex-wrap">
                              {record.has_submitted && (
                                <>
                                  <button
                                    onClick={() => handleOpenReviewModal(record)}
                                    className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 font-black text-[10px] uppercase tracking-wider rounded-lg inline-flex items-center gap-1 transition-all"
                                    title="Review & Grade Written Answers"
                                  >
                                    <ClipboardCheck size={12} />
                                    Grade
                                  </button>
                                  <button
                                    onClick={() => handlePrintStudentTranscript(selectedExamForAttendance, record)}
                                    className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-black text-[10px] uppercase tracking-wider rounded-lg inline-flex items-center gap-1 transition-all"
                                    title="Print Marked Student Transcript"
                                  >
                                    <Printer size={12} />
                                    Transcript
                                  </button>
                                </>
                              )}
                              {(record.has_started || record.has_submitted) && (
                                <button
                                  onClick={() => handleResetAttempt(record)}
                                  className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-all"
                                  title="Allow Retake / Reset Attempt"
                                >
                                  <RotateCcw size={14} />
                                </button>
                              )}
                              <button
                                onClick={() => handleRemoveStudent(record.student_reg_no)}
                                className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                                title="Remove Student"
                              >
                                <X size={14} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            <div className="p-6 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setShowAttendanceModal(false)}
                className="px-6 py-3 bg-slate-50 text-slate-500 font-black rounded-xl hover:bg-slate-100 uppercase tracking-widest text-xs transition-all"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Manual Review & Grading Modal */}
      {reviewRecord && selectedExamForAttendance && createPortal(
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[110] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-[32px] w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center">
              <div>
                <h3 className="text-xl font-black text-slate-800">Review &amp; Grade Submission</h3>
                <p className="text-xs font-bold text-slate-500 mt-0.5">
                  {reviewRecord.student_name || reviewRecord.student_reg_no} &bull; {selectedExamForAttendance.title}
                </p>
              </div>
              <button onClick={() => setReviewRecord(null)} className="text-slate-400 hover:text-slate-600 p-1">
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {(selectedExamForAttendance.questions || []).map((q, idx) => {
                const key = String(idx);
                const answers = reviewRecord.answers || {};
                const rawAns = answers[key] ?? answers[idx] ?? null;
                const isText = (q.question_type || 'multiple_choice') === 'text';
                const yourAns = isText
                  ? (rawAns !== null && String(rawAns).trim() !== '' ? String(rawAns) : 'Not answered')
                  : (rawAns !== null && rawAns !== '' ? (q.options?.[parseInt(rawAns, 10)] ?? 'Not answered') : 'Not answered');
                const expectedAns = isText
                  ? (q.correct_answer_text || 'N/A')
                  : (q.options?.[q.correct_option_index] ?? 'N/A');
                const markedCorrect = Boolean(manualGradesDraft[key]);
                return (
                  <div key={idx} className="p-4 rounded-2xl border border-slate-100 bg-slate-50/60 space-y-2">
                    <div className="flex items-start justify-between gap-4">
                      <p className="text-xs font-black text-slate-800">
                        <span className="text-slate-400 mr-1.5">Q{idx + 1}.</span>
                        {q.question_text}
                      </p>
                      <button
                        type="button"
                        onClick={() => setManualGradesDraft(prev => ({ ...prev, [key]: !prev[key] }))}
                        className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider shrink-0 transition-all ${
                          markedCorrect
                            ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                            : 'bg-red-100 text-red-700 border border-red-200'
                        }`}
                      >
                        {markedCorrect ? '✓ Marked Correct' : '✗ Marked Wrong'}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="p-2.5 bg-white rounded-xl border border-slate-100">
                        <span className="block text-[10px] font-black uppercase text-slate-400">Student Answer</span>
                        <span className="font-bold text-slate-700">{yourAns}</span>
                      </div>
                      <div className="p-2.5 bg-white rounded-xl border border-slate-100">
                        <span className="block text-[10px] font-black uppercase text-slate-400">Expected Answer</span>
                        <span className="font-bold text-emerald-700">{expectedAns}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="p-6 border-t border-slate-100 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setReviewRecord(null)}
                className="px-5 py-3 bg-slate-100 text-slate-600 font-black rounded-xl text-xs uppercase tracking-wider"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingGrades}
                onClick={handleSaveManualGrades}
                className="px-6 py-3 bg-[#0000FE] hover:bg-blue-700 text-white font-black rounded-xl text-xs uppercase tracking-wider flex items-center gap-2 disabled:opacity-50"
              >
                {savingGrades ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                Save &amp; Recalculate Score
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default OnlineExams;
