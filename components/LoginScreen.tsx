import React, { useState } from 'react';
import { User } from '../types';
import { authService } from '../services/api';
import { Stethoscope, UserPlus, LogIn } from 'lucide-react';

interface LoginScreenProps {
  onLoginSuccess: (user: User) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSignUp, setIsSignUp] = useState(false);
  const [signUpSuccess, setSignUpSuccess] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setAuthError(null);
    try {
      const { user: loggedInUser, error } = await authService.signIn(email, password);

      if (error) {
        setAuthError(error);
      } else if (loggedInUser) {
        onLoginSuccess(loggedInUser);
      }
    } catch (err) {
      setAuthError("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      setAuthError('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    setAuthError(null);
    try {
      const { success, error } = await authService.signUp(email, password);

      if (error) {
        setAuthError(error);
      } else if (success) {
        setSignUpSuccess(true);
      }
    } catch (err) {
      setAuthError("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  };

  const toggleMode = () => {
    setIsSignUp(!isSignUp);
    setAuthError(null);
    setSignUpSuccess(false);
  };

  // Show success screen after signup
  if (signUpSuccess) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
        <div className="max-w-md w-full bg-white rounded-xl shadow-lg p-8 border border-slate-200">
          <div className="flex flex-col items-center mb-6">
            <div className="w-16 h-16 rounded-full flex items-center justify-center mb-4 bg-green-100 text-green-600">
              <UserPlus size={32} />
            </div>
            <h1 className="text-2xl font-bold text-slate-800">Account Created!</h1>
            <p className="text-slate-500 text-center mt-2">
              Your account has been created successfully. An administrator must assign your role before you can log in.
            </p>
          </div>
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-700 mb-4">
            <strong>What's next?</strong> Contact your clinic administrator to assign your role (Doctor, Receptionist, or Head). Once assigned, you can sign in with your credentials.
          </div>
          <button
            onClick={() => {
              setSignUpSuccess(false);
              setIsSignUp(false);
              setPassword('');
            }}
            className="w-full font-semibold py-3 rounded-lg transition-colors flex items-center justify-center gap-2 text-white bg-medical-600 hover:bg-medical-700"
          >
            <LogIn size={18} />
            Back to Sign In
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">

      <div className="max-w-md w-full bg-white rounded-xl shadow-lg p-8 border border-slate-200 relative">

        <div className="flex flex-col items-center mb-6">
          <div className="w-16 h-16 rounded-full flex items-center justify-center mb-4 bg-medical-100 text-medical-600">
            <Stethoscope size={32} />
          </div>
          <h1 className="text-2xl font-bold text-slate-800">MediScribe AI</h1>
          <p className="text-slate-500">
            {isSignUp ? 'Create a new account' : 'Sign in to your account'}
          </p>
        </div>

        <form onSubmit={isSignUp ? handleSignUp : handleLogin} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email Address</label>
            <input
              type="email"
              required
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-medical-500 outline-none transition"
              placeholder="user@hospital.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
            <input
              type="password"
              required
              minLength={6}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-medical-500 outline-none transition"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {isSignUp && (
              <p className="text-xs text-slate-400 mt-1">Minimum 6 characters</p>
            )}
          </div>

          {authError && (
            <div className="p-3 bg-red-50 text-red-600 text-sm rounded-lg flex flex-col gap-1">
              <span>{authError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full font-semibold py-3 rounded-lg transition-colors flex items-center justify-center gap-2 text-white bg-medical-600 hover:bg-medical-700"
          >
            {loading
              ? (isSignUp ? 'Creating Account...' : 'Signing in...')
              : (isSignUp ? <><UserPlus size={18} /> Create Account</> : 'Sign In')
            }
          </button>
        </form>

        {/* Divider */}
        <div className="flex items-center gap-3 my-5">
          <div className="flex-1 h-px bg-slate-200"></div>
          <span className="text-xs text-slate-400 uppercase">or</span>
          <div className="flex-1 h-px bg-slate-200"></div>
        </div>

        {/* Google Sign In */}
        <button
          onClick={async () => {
            setAuthError(null);
            const { error } = await authService.signInWithGoogle();
            if (error) setAuthError(error);
          }}
          disabled={loading}
          className="w-full font-semibold py-3 rounded-lg transition-colors flex items-center justify-center gap-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700"
        >
          <svg width="18" height="18" viewBox="0 0 48 48">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
          </svg>
          Continue with Google
        </button>

        <div className="mt-6 pt-6 border-t border-slate-100">
          <p className="text-sm text-center text-slate-500">
            {isSignUp ? 'Already have an account?' : "Don't have an account?"}
            <button
              onClick={toggleMode}
              className="ml-1 text-medical-600 font-semibold hover:text-medical-700 transition-colors"
            >
              {isSignUp ? 'Sign In' : 'Sign Up'}
            </button>
          </p>
          {!isSignUp && (
            <p className="text-xs text-center text-slate-400 mt-2">
              Your role is determined automatically by your account settings.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
