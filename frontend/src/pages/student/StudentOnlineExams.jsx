import React, { useState, useEffect } from 'react';
import api from '../../api';
import SEO from '../../components/SEO';
import OnlineExamModal from '../../components/OnlineExamModal';
import { FileText, AlertTriangle, Play, Printer, Award, Clock } from 'lucide-react';

const StudentOnlineExams = () => {
  const [activeTab, setActiveTab] = useState('pending');
  const [pendingExams, setPendingExams] = useState([]);
  const [historyExams, setHistoryExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showExamModal, setShowExamModal] = useState(false);
  const [selectedExam, setSelectedExam] = useState(null);

  const fetchAll = async () => {
    try {
      const [pendingRes, historyRes] = await Promise.all([
        api.get('/academic/online-exams/my-pending/'),
        api.get('/academic/online-exams/my-history/')
      ]);
      setPendingExams(pendingRes.data || []);
      setHistoryExams(historyRes.data || []);
    } catch (error) {
      console.error('Error fetching online exams:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const handleOpenExam = (exam) => {
    setSelectedExam(exam);
    setShowExamModal(true);
  };

  const escapeHtml = (str) => String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const handlePrintTranscript = (item) => {
    const win = window.open('', '_blank', 'width=960,height=1050');
    if (!win) {
      alert('Please allow pop-ups in your browser to print or save your transcript.');
      return;
    }
    const logoUrl = `${window.location.origin}/logo.png`;
    const qs = Array.isArray(item.questions) ? item.questions : [];
    const answers = item.answers && typeof item.answers === 'object' ? item.answers : {};
    const manualGrades = item.manual_grades && typeof item.manual_grades === 'object' ? item.manual_grades : {};
    const passMark = Number(item.pass_mark ?? 50);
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

    const scoreVal = item.score !== null && item.score !== undefined ? Number(item.score) : 0;
    const statusLabel = scoreVal >= passMark ? 'PASS' : 'FAIL';

    win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(item.title)} - Transcript</title>
  <style>
    @page { size: A4; margin: 16mm 15mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; margin: 0; padding: 20px; background: #fff; font-size: 12px; line-height: 1.5; }
    .toolbar { display: flex; justify-content: flex-end; gap: 10px; margin-bottom: 16px; }
    .btn-print { background: #0000FE; color: #fff; border: none; padding: 10px 20px; border-radius: 8px; font-weight: 700; cursor: pointer; font-size: 12px; }
    .btn-close { background: #f1f5f9; color: #475569; border: none; padding: 10px 16px; border-radius: 8px; font-weight: 700; cursor: pointer; font-size: 12px; }
    .header { display: flex; align-items: center; gap: 16px; border-bottom: 3px double #0000FE; padding-bottom: 12px; margin-bottom: 16px; }
    .header img { width: 64px; height: 64px; object-fit: contain; }
    .header-text h1 { margin: 0; font-size: 18px; color: #0000FE; text-transform: uppercase; }
    .header-text p { margin: 2px 0 0; font-size: 11px; color: #475569; font-weight: 600; }
    .doc-title { text-align: center; background: #f8fafc; border: 1px solid #cbd5e1; padding: 8px 12px; border-radius: 6px; margin-bottom: 14px; }
    .doc-title h2 { margin: 0; font-size: 15px; text-transform: uppercase; color: #0f172a; }
    .meta-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px 16px; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 14px; margin-bottom: 16px; background: #fcfcfd; }
    .meta-item strong { color: #475569; font-size: 10px; text-transform: uppercase; display: block; }
    .meta-item span { font-weight: 700; color: #0f172a; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11px; }
    th, td { border: 1px solid #cbd5e1; padding: 7px 9px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-size: 10px; text-transform: uppercase; color: #334155; }
    .badge-pass { color: #047857; font-weight: 800; }
    .badge-fail { color: #dc2626; font-weight: 800; }
    .sig-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 32px; page-break-inside: avoid; }
    .sig-box { border-top: 1px solid #475569; padding-top: 6px; text-align: center; font-size: 10px; font-weight: 700; color: #475569; text-transform: uppercase; }
    @media print { .toolbar { display: none !important; } body { padding: 0; } }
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
  <div class="doc-title"><h2>OFFICIAL MARKED EXAMINATION TRANSCRIPT</h2></div>
  <div class="meta-grid">
    <div class="meta-item"><strong>Candidate Name</strong><span>${escapeHtml(item.student_name || item.student_reg_no)}</span></div>
    <div class="meta-item"><strong>Registration No / Email</strong><span>${escapeHtml(item.registration_number || item.student_reg_no)}</span></div>
    <div class="meta-item"><strong>Course / Program</strong><span>${escapeHtml(item.course_name || item.class_name || 'General')}</span></div>
    <div class="meta-item"><strong>Module / Unit</strong><span>${escapeHtml([item.semester_name, item.unit_code ? `${item.unit_code} - ${item.unit_name}` : item.unit_name].filter(Boolean).join(' / ') || 'General Assessment')}</span></div>
    <div class="meta-item"><strong>Examination Title</strong><span>${escapeHtml(item.title)}</span></div>
    <div class="meta-item"><strong>Submitted On</strong><span>${escapeHtml(item.submitted_at ? new Date(item.submitted_at).toLocaleString() : 'N/A')}</span></div>
    <div class="meta-item"><strong>Score &amp; Marks</strong><span>${scoreVal.toFixed(1)}% (${correctCount} / ${qs.length})</span></div>
    <div class="meta-item"><strong>Final Result (Pass: ${passMark}%)</strong><span class="${scoreVal >= passMark ? 'badge-pass' : 'badge-fail'}">${statusLabel}</span></div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:36px;text-align:center;">#</th>
        <th>Question</th>
        <th>Your Answer</th>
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
</body>
</html>`);
    win.document.close();
  };

  if (loading) {
    return (
      <div className="p-10 flex justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#0000FE]"></div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-6 sm:p-10 space-y-8">
      <SEO title="Online Exams" />

      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-slate-800 tracking-tight">Online Exams</h1>
          <p className="text-slate-500 font-medium text-sm mt-1">
            Take assigned assessments and view or print your marked transcripts.
          </p>
        </div>
        <div className="flex bg-slate-100 p-1 rounded-2xl shrink-0">
          <button
            onClick={() => setActiveTab('pending')}
            className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
              activeTab === 'pending' ? 'bg-white text-[#0000FE] shadow-sm' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            Pending ({pendingExams.length})
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
              activeTab === 'history' ? 'bg-white text-[#0000FE] shadow-sm' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            Completed &amp; Transcripts ({historyExams.length})
          </button>
        </div>
      </div>

      {activeTab === 'history' ? (
        historyExams.length === 0 ? (
          <div className="bg-white border border-slate-100 rounded-[32px] p-16 text-center space-y-4 shadow-xl shadow-slate-100/50">
            <div className="w-16 h-16 bg-slate-50 text-slate-400 rounded-2xl flex items-center justify-center mx-auto">
              <Award size={32} />
            </div>
            <h2 className="text-xl font-black text-slate-700">No Completed Exams Yet</h2>
            <p className="text-slate-400 text-sm font-medium max-w-sm mx-auto">
              Your submitted online exams and downloadable transcripts will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {historyExams.map((item) => {
              const passed = item.score !== null && Number(item.score) >= (item.pass_mark ?? 50);
              return (
                <div key={item.attendance_id} className="bg-white border border-slate-100 rounded-[24px] p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 bg-blue-50 text-blue-600 rounded-full text-[10px] font-black uppercase tracking-wider">
                        {item.course_name || item.class_name}
                      </span>
                      {(item.semester_name || item.unit_name) && (
                        <span className="text-[11px] font-bold text-slate-400">
                          {[item.semester_name, item.unit_name].filter(Boolean).join(' • ')}
                        </span>
                      )}
                    </div>
                    <h3 className="text-lg font-black text-slate-800">{item.title}</h3>
                    <p className="text-xs font-bold text-slate-400 flex items-center gap-1.5">
                      <Clock size={12} />
                      Submitted {item.submitted_at ? new Date(item.submitted_at).toLocaleString() : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    {item.release_results ? (
                      <>
                        <div className="text-right">
                          <span className={`text-2xl font-black ${passed ? 'text-emerald-600' : 'text-red-500'}`}>
                            {Number(item.score ?? 0).toFixed(1)}%
                          </span>
                          <span className={`block text-[10px] font-black uppercase tracking-widest ${passed ? 'text-emerald-600' : 'text-red-500'}`}>
                            {passed ? 'PASS' : 'FAIL'}
                          </span>
                        </div>
                        <button
                          onClick={() => handlePrintTranscript(item)}
                          className="px-4 py-2.5 bg-[#0000FE] hover:bg-blue-700 text-white font-black rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 shadow transition-all"
                        >
                          <Printer size={14} />
                          Transcript
                        </button>
                      </>
                    ) : (
                      <span className="px-3 py-1.5 bg-amber-50 text-amber-700 rounded-xl text-xs font-black">
                        Pending Instructor Review
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : pendingExams.length === 0 ? (
        <div className="bg-white border border-slate-100 rounded-[32px] p-16 text-center space-y-4 shadow-xl shadow-slate-100/50">
          <div className="w-16 h-16 bg-slate-50 text-slate-400 rounded-2xl flex items-center justify-center mx-auto">
            <FileText size={32} />
          </div>
          <h2 className="text-xl font-black text-slate-700">No Pending Online Exams</h2>
          <p className="text-slate-400 text-sm font-medium max-w-sm mx-auto">
            You do not have any active online exams assigned at the moment. Keep learning!
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8">
          {pendingExams.map((examRecord) => (
            <div 
              key={examRecord.id}
              className="bg-white border border-slate-100 rounded-[32px] p-8 sm:p-10 shadow-2xl shadow-slate-100/40 flex flex-col md:flex-row gap-8 justify-between items-stretch"
            >
              <div className="flex-1 space-y-6">
                <div>
                  <span className="px-3 py-1 bg-blue-50 text-blue-600 rounded-full text-[10px] font-black uppercase tracking-wider">
                    {examRecord.exam_class}
                  </span>
                  <h2 className="text-2xl font-black text-slate-800 tracking-tight mt-2">{examRecord.exam_title}</h2>
                  <p className="text-slate-400 font-bold text-xs mt-1">Duration Limit: {examRecord.exam_duration} Minutes</p>
                </div>

                <div className="p-6 bg-amber-50/70 border border-amber-100 rounded-2xl space-y-4">
                  <div className="flex items-center gap-2 text-amber-800">
                    <AlertTriangle size={18} />
                    <h3 className="text-xs font-black uppercase tracking-widest">Important Instructions</h3>
                  </div>
                  <ul className="list-disc pl-5 text-[11px] text-amber-800/90 font-bold space-y-2 leading-relaxed">
                    <li>This assessment is strictly timed and must be completed in one sitting.</li>
                    <li>The countdown timer begins immediately when you click <strong>Start Exam Now</strong> and cannot be paused.</li>
                    <li>Make sure you have a reliable internet connection and a quiet environment.</li>
                    <li>Do not refresh or close the page. The system auto-submits when the time limit expires.</li>
                  </ul>
                </div>
              </div>

              <div className="flex items-center justify-center shrink-0 md:border-l md:border-slate-50 md:pl-8">
                <button
                  onClick={() => handleOpenExam(examRecord)}
                  className="w-full md:w-auto px-8 py-5 bg-[#0000FE] hover:bg-blue-700 text-white font-black rounded-2xl text-xs uppercase tracking-widest shadow-lg shadow-blue-500/10 flex items-center justify-center gap-2 group transition-all"
                >
                  <Play size={16} className="fill-white" />
                  Start Exam Now
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showExamModal && selectedExam && (
        <OnlineExamModal
          examId={selectedExam.exam}
          examTitle={selectedExam.exam_title}
          examClass={selectedExam.exam_class}
          examDuration={selectedExam.exam_duration}
          onClose={() => {
            setShowExamModal(false);
            fetchAll();
          }}
        />
      )}
    </div>
  );
};

export default StudentOnlineExams;
