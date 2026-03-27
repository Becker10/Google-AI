import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Zap, LogIn, Mail, Lock, User, ArrowRight, Chrome, AlertCircle } from 'lucide-react';
import { 
  auth, 
  googleProvider, 
  signInWithPopup, 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword,
  updateProfile
} from '../firebase';

export default function Login() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleGoogleLogin = async () => {
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      if (isLogin) {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        if (name.trim()) {
          await updateProfile(userCredential.user, { displayName: name });
        }
      }
    } catch (err: any) {
      let message = "An error occurred";
      if (err.code === 'auth/user-not-found') message = "User not found";
      if (err.code === 'auth/wrong-password') message = "Incorrect password";
      if (err.code === 'auth/email-already-in-use') message = "Email already in use";
      if (err.code === 'auth/weak-password') message = "Password is too weak";
      if (err.code === 'auth/operation-not-allowed') message = "Email/Password login is not enabled in the console.";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen aura-gradient flex flex-col items-center justify-center p-6">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass p-8 md:p-12 rounded-3xl max-w-md w-full space-y-8 shadow-2xl relative overflow-hidden"
      >
        {/* Header */}
        <div className="flex flex-col items-center gap-4 text-center">
          <motion.div 
            whileHover={{ rotate: 5 }}
            className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center shadow-lg"
          >
            <Zap className="w-10 h-10 text-black" />
          </motion.div>
          <div className="space-y-1">
            <h1 className="text-4xl font-serif font-bold tracking-tight">Aura</h1>
            <p className="text-aura-muted text-sm">
              {isLogin ? "Welcome back to the engine." : "Create your deep work profile."}
            </p>
          </div>
        </div>

        {/* Error Message */}
        <AnimatePresence mode="wait">
          {error && (
            <motion.div 
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 flex items-center gap-3 text-red-400 text-sm"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <p>{error}</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {!isLogin && (
            <div className="space-y-2">
              <label className="text-[10px] uppercase tracking-widest text-aura-muted font-bold px-1">Full Name</label>
              <div className="relative group">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-aura-muted group-focus-within:text-white transition-colors" />
                <input 
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="John Doe"
                  className="w-full bg-white/5 border border-aura-border rounded-xl py-3 pl-12 pr-4 text-sm focus:outline-none focus:border-white/40 transition-all"
                />
              </div>
            </div>
          )}

          <div className="space-y-2">
            <label className="text-[10px] uppercase tracking-widest text-aura-muted font-bold px-1">Email Address</label>
            <div className="relative group">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-aura-muted group-focus-within:text-white transition-colors" />
              <input 
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full bg-white/5 border border-aura-border rounded-xl py-3 pl-12 pr-4 text-sm focus:outline-none focus:border-white/40 transition-all"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[10px] uppercase tracking-widest text-aura-muted font-bold px-1">Password</label>
            <div className="relative group">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-aura-muted group-focus-within:text-white transition-colors" />
              <input 
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-white/5 border border-aura-border rounded-xl py-3 pl-12 pr-4 text-sm focus:outline-none focus:border-white/40 transition-all"
              />
            </div>
          </div>

          <button 
            type="submit"
            disabled={loading}
            className="w-full bg-white text-black font-bold py-4 rounded-xl flex items-center justify-center gap-2 hover:bg-gray-200 transition-all active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100"
          >
            {loading ? (
              <div className="w-5 h-5 border-2 border-black/20 border-t-black rounded-full animate-spin" />
            ) : (
              <>
                {isLogin ? "Sign In" : "Create Account"}
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Divider */}
        <div className="relative py-2">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-aura-border"></div>
          </div>
          <div className="relative flex justify-center text-[10px] uppercase tracking-widest">
            <span className="bg-black px-4 text-aura-muted">Or continue with</span>
          </div>
        </div>

        {/* Social Login */}
        <button 
          onClick={handleGoogleLogin}
          className="w-full bg-white/5 border border-aura-border text-white font-medium py-3 rounded-xl flex items-center justify-center gap-3 hover:bg-white/10 transition-all active:scale-[0.98]"
        >
          <Chrome className="w-5 h-5" />
          Google
        </button>

        {/* Footer */}
        <div className="text-center">
          <button 
            onClick={() => setIsLogin(!isLogin)}
            className="text-xs text-aura-muted hover:text-white transition-colors"
          >
            {isLogin ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
          </button>
        </div>
      </motion.div>

      {/* Quote */}
      <motion.p 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5 }}
        className="mt-8 text-xs italic text-aura-muted/60"
      >
        "Focus is the new IQ."
      </motion.p>
    </div>
  );
}
