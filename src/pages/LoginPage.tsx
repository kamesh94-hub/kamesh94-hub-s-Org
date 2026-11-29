import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { UserRole } from '../types';
import { INITIAL_USERS } from '../data/mockData';
import {
  Layers,
  Lock,
  Mail,
  User as UserIcon,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Building2,
  GraduationCap,
  Loader2,
  AlertCircle
} from 'lucide-react';

export const LoginPage: React.FC = () => {
  const {
    setCurrentUser,
    setCurrentPage,
    loginWithGoogle,
    loginWithEmail,
    registerWithEmailAccount,
    isLoading
  } = useApp();

  const [isRegister, setIsRegister] = useState(false);
  const [selectedRole, setSelectedRole] = useState<UserRole>('student');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [department, setDepartment] = useState('Computer Science & Engineering');
  const [idNumber, setIdNumber] = useState('');

  // Touched state for real-time validation highlighting
  const [touched, setTouched] = useState<{ [key: string]: boolean }>({});
  const [formErrors, setFormErrors] = useState<{ [key: string]: string }>({});

  // Real-time validation computation
  useEffect(() => {
    const errors: { [key: string]: string } = {};

    if (!email.trim()) {
      errors.email = 'Email address is required';
    } else if (!email.includes('@') || !email.includes('.')) {
      errors.email = 'Please enter a valid institutional email address';
    }

    if (!password) {
      errors.password = 'Password is required';
    } else if (password.length < 6) {
      errors.password = 'Password must be at least 6 characters long';
    }

    if (isRegister) {
      if (!name.trim()) {
        errors.name = 'Full name is required';
      }
      if (!idNumber.trim()) {
        errors.idNumber = selectedRole === 'student' ? 'Student ID / PRN is required' : 'Employee ID is required';
      }
    }

    setFormErrors(errors);
  }, [email, password, name, idNumber, isRegister, selectedRole]);

  const handleBlur = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ email: true, password: true, name: true, idNumber: true });

    if (Object.keys(formErrors).length > 0) {
      return;
    }

    if (isRegister) {
      await registerWithEmailAccount(email, password, name, selectedRole, department, idNumber);
    } else {
      await loginWithEmail(email, password, selectedRole);
    }
  };

  const handleQuickLogin = (role: UserRole) => {
    const user = INITIAL_USERS.find((u) => u.role === role) || INITIAL_USERS[0];
    setCurrentUser(user);
    if (role === 'student') setCurrentPage('student-dashboard');
    else if (role === 'faculty') setCurrentPage('faculty-dashboard');
    else setCurrentPage('admin-dashboard');
  };

  const getInputClassName = (field: string) => {
    const hasError = touched[field] && formErrors[field];
    return `w-full text-xs pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border transition focus:outline-none focus:ring-2 ${
      hasError
        ? 'border-rose-500 ring-rose-500/30 text-rose-200'
        : 'border-slate-700/80 text-white focus:ring-cyan-500/50 focus:border-cyan-400'
    }`;
  };

  return (
    <div className="min-h-screen py-10 px-4 flex flex-col justify-center items-center bg-[#070D1F] select-none">
      <div className="w-full max-w-md bg-[#0A1128] border border-slate-800 rounded-2xl shadow-2xl p-6 sm:p-8 space-y-6">
        
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex h-12 w-12 rounded-2xl bg-gradient-to-br from-cyan-500 to-blue-600 items-center justify-center shadow-lg shadow-cyan-500/20 mb-1">
            <Layers className="h-6 w-6 text-white" />
          </div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight">
            CampusFlow <span className="text-cyan-400">AI</span>
          </h2>
          <p className="text-xs text-slate-400">Intelligent College Event Management Platform</p>
        </div>

        {/* Role Selector Tabs */}
        <div className="space-y-1.5">
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Select Portal Role
          </label>
          <div className="grid grid-cols-3 gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
            {(['student', 'faculty', 'admin'] as UserRole[]).map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setSelectedRole(role)}
                className={`py-2 text-xs font-bold rounded-lg capitalize transition-all ${
                  selectedRole === role
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {role === 'admin' ? 'Admin' : role}
              </button>
            ))}
          </div>
        </div>

        {/* Prominent Google Sign In Button */}
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => loginWithGoogle(selectedRole)}
            disabled={isLoading}
            className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 hover:border-cyan-500/50 text-white font-semibold text-xs sm:text-sm transition-all flex items-center justify-center gap-3 shadow-md group"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
            </svg>
            <span>Sign in with Google ({selectedRole.toUpperCase()})</span>
          </button>

          <div className="flex items-center my-2">
            <div className="flex-1 border-t border-slate-800"></div>
            <span className="px-3 text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Or institutional email</span>
            <div className="flex-1 border-t border-slate-800"></div>
          </div>
        </div>

        {/* Email Form with Real-time Validation Feedback */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {isRegister && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Full Name</label>
                <div className="relative">
                  <UserIcon className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onBlur={() => handleBlur('name')}
                    placeholder="e.g. Aarav Patel"
                    className={getInputClassName('name')}
                  />
                </div>
                {touched.name && formErrors.name && (
                  <p className="text-[11px] text-rose-400 mt-1 flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" /> {formErrors.name}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  {selectedRole === 'student' ? 'Student ID / PRN' : 'Employee ID'}
                </label>
                <input
                  type="text"
                  value={idNumber}
                  onChange={(e) => setIdNumber(e.target.value)}
                  onBlur={() => handleBlur('idNumber')}
                  placeholder={selectedRole === 'student' ? '2024-AIDS-042' : 'FAC-CSE-912'}
                  className={`w-full text-xs px-3 py-2.5 rounded-xl bg-slate-950 border transition focus:outline-none focus:ring-2 ${
                    touched.idNumber && formErrors.idNumber
                      ? 'border-rose-500 ring-rose-500/30 text-rose-200'
                      : 'border-slate-700/80 text-white focus:ring-cyan-500/50 focus:border-cyan-400'
                  }`}
                />
                {touched.idNumber && formErrors.idNumber && (
                  <p className="text-[11px] text-rose-400 mt-1 flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" /> {formErrors.idNumber}
                  </p>
                )}
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Email Address</label>
            <div className="relative">
              <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={() => handleBlur('email')}
                placeholder={
                  selectedRole === 'admin'
                    ? 'dean.academics@campusflow.edu'
                    : selectedRole === 'faculty'
                    ? 'ananya.sen@cse.campusflow.edu'
                    : 'aarav.patel@student.campusflow.edu'
                }
                className={getInputClassName('email')}
              />
            </div>
            {touched.email && formErrors.email && (
              <p className="text-[11px] text-rose-400 mt-1 flex items-center gap-1">
                <AlertCircle className="h-3 w-3" /> {formErrors.email}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Password</label>
            <div className="relative">
              <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onBlur={() => handleBlur('password')}
                placeholder="••••••••"
                className={getInputClassName('password')}
              />
            </div>
            {touched.password && formErrors.password && (
              <p className="text-[11px] text-rose-400 mt-1 flex items-center gap-1">
                <AlertCircle className="h-3 w-3" /> {formErrors.password}
              </p>
            )}
          </div>

          {isRegister && (
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Department</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full text-xs px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700/80 text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-400 transition"
              >
                <option value="Computer Science & Engineering">Computer Science & Engineering</option>
                <option value="Artificial Intelligence & Data Science">Artificial Intelligence & Data Science</option>
                <option value="Electronics & Communication">Electronics & Communication</option>
                <option value="Mechanical & Mechatronics">Mechanical & Mechatronics</option>
              </select>
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-xs sm:text-sm transition shadow-lg shadow-cyan-500/20 flex items-center justify-center gap-2"
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-slate-950" />
            ) : (
              <>
                {isRegister ? 'Create Account' : `Sign In as ${selectedRole.toUpperCase()}`}
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        {/* Instant Demo Quick Access & Manual Credentials Guide */}
        <div className="pt-3 border-t border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Demo Credentials for Manual Login:
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedRole('admin');
                setEmail('dean.academics@campusflow.edu');
                setPassword('password123');
              }}
              className="p-2.5 rounded-xl bg-slate-950 hover:bg-slate-900 border border-slate-800 hover:border-cyan-500/50 text-left transition group"
            >
              <div className="flex items-center gap-1.5 mb-1">
                <ShieldCheck className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                <span className="text-[11px] font-bold text-white">Dean (Admin)</span>
              </div>
              <p className="text-[9px] text-slate-400 truncate">dean.academics@campusflow.edu</p>
              <p className="text-[9px] text-cyan-400 font-mono mt-0.5">pass: password123</p>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedRole('faculty');
                setEmail('ananya.sen@cse.campusflow.edu');
                setPassword('password123');
              }}
              className="p-2.5 rounded-xl bg-slate-950 hover:bg-slate-900 border border-slate-800 hover:border-blue-500/50 text-left transition group"
            >
              <div className="flex items-center gap-1.5 mb-1">
                <Building2 className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                <span className="text-[11px] font-bold text-white">Faculty</span>
              </div>
              <p className="text-[9px] text-slate-400 truncate">ananya.sen@cse...</p>
              <p className="text-[9px] text-blue-400 font-mono mt-0.5">pass: password123</p>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedRole('student');
                setEmail('aarav.patel@student.campusflow.edu');
                setPassword('password123');
              }}
              className="p-2.5 rounded-xl bg-slate-950 hover:bg-slate-900 border border-slate-800 hover:border-emerald-500/50 text-left transition group"
            >
              <div className="flex items-center gap-1.5 mb-1">
                <GraduationCap className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span className="text-[11px] font-bold text-white">Student</span>
              </div>
              <p className="text-[9px] text-slate-400 truncate">aarav.patel@student...</p>
              <p className="text-[9px] text-emerald-400 font-mono mt-0.5">pass: password123</p>
            </button>
          </div>
        </div>

        {/* Toggle Register / Login */}
        <div className="text-center pt-2">
          <button
            type="button"
            onClick={() => {
              setIsRegister(!isRegister);
              setTouched({});
            }}
            className="text-xs text-slate-400 hover:text-cyan-300 transition"
          >
            {isRegister ? 'Already registered? Sign In' : "Don't have an account? Register"}
          </button>
        </div>

      </div>
    </div>
  );
};
