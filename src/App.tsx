import { useState, useEffect, useMemo } from 'react';
import { 
  Timer, 
  Settings, 
  Plus, 
  CheckCircle2, 
  Circle, 
  Zap, 
  BrainCircuit,
  ChevronRight,
  Clock,
  Flame,
  X,
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
  Target as TargetIcon,
  LogOut,
  Layout,
  Brain,
  ArrowRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format } from 'date-fns';
import ReactMarkdown from 'react-markdown';
import { 
  doc, 
  onSnapshot, 
  setDoc, 
  collection, 
  query, 
  orderBy, 
  addDoc, 
  updateDoc, 
  deleteDoc,
  getDoc,
  where
} from 'firebase/firestore';
import { cn } from './lib/utils';
import { Task, Goal, UserProfile } from './types';
import { auraAI } from './services/ai';
import { auth, onAuthStateChanged, logout, User, db } from './firebase';
import Login from './components/Login';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'timer' | 'goals'>('dashboard');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  const [isAddingTask, setIsAddingTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [newTaskGoalId, setNewTaskGoalId] = useState<string>('');
  
  const [isAddingGoal, setIsAddingGoal] = useState(false);
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalDescription, setNewGoalDescription] = useState('');
  const [newGoalDeadline, setNewGoalDeadline] = useState('');

  const [aiPlan, setAiPlan] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  // Timer State
  const [workDuration, setWorkDuration] = useState(25);
  const [breakDuration, setBreakDuration] = useState(5);
  const [timeLeft, setTimeLeft] = useState(25 * 60);
  const [isActive, setIsActive] = useState(false);
  const [timerMode, setTimerMode] = useState<'work' | 'break'>('work');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Firestore Sync
  useEffect(() => {
    if (!isAuthReady || !currentUser) {
      setTasks([]);
      setGoals([]);
      setUserProfile(null);
      return;
    }

    // Sync User Profile
    const userDocRef = doc(db, 'users', currentUser.uid);
    const unsubProfile = onSnapshot(userDocRef, (docSnap) => {
      if (docSnap.exists()) {
        setUserProfile(docSnap.data() as UserProfile);
      } else {
        // Initialize profile if it doesn't exist
        const initialProfile: UserProfile = {
          name: currentUser.displayName || 'User',
          focusScore: 0,
          dailyGoal: 5,
          completedTasks: 0
        };
        setDoc(userDocRef, initialProfile).catch(error => handleFirestoreError(error, OperationType.WRITE, userDocRef.path));
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, userDocRef.path);
    });

    // Sync Tasks
    const tasksRef = collection(db, 'users', currentUser.uid, 'tasks');
    const tasksQuery = query(tasksRef, orderBy('createdAt', 'desc'));
    const unsubTasks = onSnapshot(tasksQuery, (snapshot) => {
      const tasksData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Task));
      setTasks(tasksData);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, tasksRef.path);
    });

    // Sync Goals
    const goalsRef = collection(db, 'users', currentUser.uid, 'goals');
    const unsubGoals = onSnapshot(goalsRef, (snapshot) => {
      const goalsData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Goal));
      if (goalsData.length === 0 && snapshot.metadata.fromCache === false) {
        // Initialize default goals if empty
        const defaultGoals = [
          { title: 'Launch Aura SaaS', description: 'Complete core features and deploy to production.', deadline: '2026-06-01', progress: 65, createdAt: new Date().toISOString(), uid: currentUser.uid },
          { title: 'Deep Work Mastery', description: 'Maintain a 30-day streak of 4+ hours of deep work.', deadline: '2026-04-15', progress: 40, createdAt: new Date().toISOString(), uid: currentUser.uid }
        ];
        defaultGoals.forEach(g => addDoc(goalsRef, g).catch(error => handleFirestoreError(error, OperationType.CREATE, goalsRef.path)));
      }
      setGoals(goalsData);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, goalsRef.path);
    });

    return () => {
      unsubProfile();
      unsubTasks();
      unsubGoals();
    };
  }, [isAuthReady, currentUser]);

  useEffect(() => {
    let interval: any = null;
    if (isActive && timeLeft > 0) {
      interval = setInterval(() => {
        setTimeLeft((prev) => prev - 1);
      }, 1000);
    } else if (timeLeft === 0) {
      setIsActive(false);
      if (timerMode === 'work') {
        alert("Deep Work session complete! Time for a restorative break.");
        setTimerMode('break');
        setTimeLeft(breakDuration * 60);
      } else {
        alert("Break over. Ready for another deep work session?");
        setTimerMode('work');
        setTimeLeft(workDuration * 60);
      }
    }
    return () => clearInterval(interval);
  }, [isActive, timeLeft, timerMode]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const addTask = async () => {
    if (!newTaskTitle.trim() || !currentUser) return;
    
    const newTask = {
      title: newTaskTitle,
      priority: newTaskPriority,
      status: 'todo',
      createdAt: new Date().toISOString(),
      tags: [],
      goalId: newTaskGoalId || null,
      uid: currentUser.uid
    };

    try {
      await addDoc(collection(db, 'users', currentUser.uid, 'tasks'), newTask);
      setNewTaskTitle('');
      setNewTaskPriority('medium');
      setIsAddingTask(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${currentUser.uid}/tasks`);
    }
  };

  const toggleTask = async (id: string, currentStatus: string) => {
    if (!currentUser) return;
    const taskRef = doc(db, 'users', currentUser.uid, 'tasks', id);
    try {
      await updateDoc(taskRef, {
        status: currentStatus === 'completed' ? 'todo' : 'completed'
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, taskRef.path);
    }
  };

  const deleteTask = async (id: string) => {
    if (!currentUser) return;
    try {
      await deleteDoc(doc(db, 'users', currentUser.uid, 'tasks', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${currentUser.uid}/tasks/${id}`);
    }
  };

  const generateAiPlan = async () => {
    if (tasks.length === 0) return;
    setIsAnalyzing(true);
    const plan = await auraAI.prioritizeTasks(tasks);
    setAiPlan(plan);
    setIsAnalyzing(false);
  };

  const addGoal = async (title: string, description: string, deadline: string) => {
    if (!currentUser || !title.trim()) return;
    const newGoal = {
      title,
      description,
      deadline,
      progress: 0,
      createdAt: new Date().toISOString(),
      uid: currentUser.uid
    };
    try {
      await addDoc(collection(db, 'users', currentUser.uid, 'goals'), newGoal);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${currentUser.uid}/goals`);
    }
  };

  const updateGoalProgress = async (id: string, progress: number) => {
    if (!currentUser) return;
    try {
      await updateDoc(doc(db, 'users', currentUser.uid, 'goals', id), { progress });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${currentUser.uid}/goals/${id}`);
    }
  };

  const deleteGoal = async (id: string) => {
    if (!currentUser) return;
    try {
      await deleteDoc(doc(db, 'users', currentUser.uid, 'goals', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${currentUser.uid}/goals/${id}`);
    }
  };

  const switchTimerMode = (mode: 'work' | 'break') => {
    setIsActive(false);
    setTimerMode(mode);
    setTimeLeft(mode === 'work' ? workDuration * 60 : breakDuration * 60);
  };

  const handleLogout = () => logout();

  const alignmentScore = useMemo(() => {
    if (tasks.length === 0) return 0;
    const alignedTasks = tasks.filter(t => t.goalId);
    return Math.round((alignedTasks.length / tasks.length) * 100);
  }, [tasks]);

  if (!isAuthReady) {
    return (
      <div className="min-h-screen aura-gradient flex items-center justify-center">
        <Zap className="w-8 h-8 text-white animate-pulse" />
      </div>
    );
  }

  if (!currentUser) {
    return <Login />;
  }

  return (
    <div className="min-h-screen aura-gradient flex flex-col">
      {/* Navigation */}
      <nav className="h-16 border-b border-aura-border flex items-center justify-between px-6 glass sticky top-0 z-50">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center">
            <Zap className="w-5 h-5 text-black" />
          </div>
          <span className="font-serif text-xl font-bold tracking-tight">Aura</span>
        </div>
        
        <div className="flex items-center gap-6">
          <button 
            onClick={() => setActiveTab('dashboard')}
            className={cn("text-sm font-medium transition-colors", activeTab === 'dashboard' ? "text-white" : "text-aura-muted hover:text-white")}
          >
            Dashboard
          </button>
          <button 
            onClick={() => setActiveTab('timer')}
            className={cn("text-sm font-medium transition-colors", activeTab === 'timer' ? "text-white" : "text-aura-muted hover:text-white")}
          >
            Focus
          </button>
          <button 
            onClick={() => setActiveTab('goals')}
            className={cn("text-sm font-medium transition-colors", activeTab === 'goals' ? "text-white" : "text-aura-muted hover:text-white")}
          >
            Goals
          </button>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10">
            <Flame className="w-4 h-4 text-white" />
            <span className="text-xs font-bold">12 Day Streak</span>
          </div>
          <button 
            onClick={handleLogout}
            className="p-2 text-aura-muted hover:text-white transition-colors"
            title="Logout"
          >
            <LogOut className="w-5 h-5" />
          </button>
          <img 
            src={currentUser.photoURL || `https://ui-avatars.com/api/?name=${currentUser.displayName}`} 
            alt="Profile" 
            className="w-8 h-8 rounded-full border border-aura-border"
            referrerPolicy="no-referrer"
          />
        </div>
      </nav>

      <main className="flex-1 p-6 max-w-7xl mx-auto w-full">
        <AnimatePresence mode="wait">
          {activeTab === 'dashboard' && (
            <motion.div 
              key="dashboard"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="grid grid-cols-1 lg:grid-cols-3 gap-6"
            >
              {/* Left Column: Tasks */}
              <div className="lg:col-span-2 space-y-6">
                <header className="flex items-center justify-between">
                  <div>
                    <h1 className="text-3xl font-serif font-bold">Good morning, {currentUser.displayName?.split(' ')[0]}</h1>
                    <p className="text-aura-muted">You have {tasks.filter(t => t.status !== 'completed').length} tasks to focus on today.</p>
                  </div>
                  <button 
                    onClick={() => setIsAddingTask(true)}
                    className="bg-white text-black hover:bg-gray-200 px-4 py-2 rounded-xl flex items-center gap-2 transition-all font-bold"
                  >
                    <Plus className="w-4 h-4" />
                    New Task
                  </button>
                </header>

                {/* AI Insights Section */}
                <div className="glass rounded-2xl p-6 relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-4 opacity-10">
                    <BrainCircuit className="w-24 h-24" />
                  </div>
                  <div className="flex items-center gap-2 mb-4">
                    <Sparkles className="w-5 h-5 text-white" />
                    <h2 className="text-lg font-semibold">Aura Intelligence</h2>
                  </div>
                  
                  {aiPlan ? (
                    <div className="markdown-body max-w-none">
                      <ReactMarkdown>{aiPlan}</ReactMarkdown>
                      <button 
                        onClick={() => setAiPlan(null)}
                        className="mt-4 text-xs text-aura-muted hover:text-white underline"
                      >
                        Clear Plan
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-8 text-center">
                      <p className="text-aura-muted mb-4">Let Aura analyze your workload and suggest a deep work strategy.</p>
                      <button 
                        onClick={generateAiPlan}
                        disabled={isAnalyzing || tasks.length === 0}
                        className="px-6 py-2 rounded-full border border-white text-white hover:bg-white hover:text-black transition-all disabled:opacity-50"
                      >
                        {isAnalyzing ? "Analyzing..." : "Generate Strategy"}
                      </button>
                    </div>
                  )}
                </div>

                {/* Task List */}
                <div className="space-y-3">
                  {tasks.map((task) => (
                    <motion.div 
                      layout
                      key={task.id}
                      className="glass rounded-xl p-4 flex items-center gap-4 group hover:border-white/30 transition-all"
                    >
                      <button onClick={() => toggleTask(task.id, task.status)}>
                        {task.status === 'completed' ? (
                          <CheckCircle2 className="w-6 h-6 text-white" />
                        ) : (
                          <Circle className="w-6 h-6 text-aura-muted group-hover:text-white" />
                        )}
                      </button>
                      <div className="flex-1">
                        <h3 className={cn("font-medium", task.status === 'completed' && "text-aura-muted line-through")}>
                          {task.title}
                        </h3>
                        <div className="flex items-center gap-3 mt-1">
                          <span className={cn(
                            "text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded",
                            task.priority === 'urgent' ? "bg-white text-black" :
                            task.priority === 'high' ? "bg-aura-secondary text-white" :
                            task.priority === 'medium' ? "bg-aura-border text-aura-muted" :
                            "bg-aura-border/50 text-aura-muted/50"
                          )}>
                            {task.priority}
                          </span>
                          <span className="text-[10px] text-aura-muted flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {task.createdAt ? format(new Date(task.createdAt), 'h:mm a') : 'Just now'}
                          </span>
                        </div>
                      </div>
                      <button 
                        onClick={() => deleteTask(task.id)}
                        className="opacity-0 group-hover:opacity-100 p-2 text-aura-muted hover:text-red-500 transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </motion.div>
                  ))}
                  
                  {tasks.length === 0 && (
                    <div className="text-center py-12 border-2 border-dashed border-aura-border rounded-2xl">
                      <p className="text-aura-muted">No tasks yet. Start by adding your first big goal.</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Stats & Goals */}
              <div className="space-y-6">
                <div className="glass rounded-2xl p-6">
                  <h2 className="text-lg font-semibold mb-4">Daily Focus</h2>
                  <div className="flex items-end justify-between mb-2">
                    <span className="text-4xl font-serif font-bold">{userProfile?.focusScore || 0}</span>
                    <span className="text-white text-sm font-bold">+5% from yesterday</span>
                  </div>
                  <div className="w-full bg-aura-border h-2 rounded-full overflow-hidden">
                    <div 
                      className="bg-white h-full transition-all duration-1000" 
                      style={{ width: `${userProfile?.focusScore || 0}%` }}
                    />
                  </div>
                  <p className="text-xs text-aura-muted mt-4">You're in the top 5% of focused users today.</p>
                </div>

                <div className="glass rounded-2xl p-6">
                  <h2 className="text-lg font-semibold mb-4">Active Goals</h2>
                  <div className="space-y-4">
                    {goals.map(goal => (
                      <div key={goal.id} className="group cursor-pointer">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-medium">{goal.title}</span>
                          <span className="text-xs text-aura-muted">{goal.progress}%</span>
                        </div>
                        <div className="w-full bg-aura-border h-1.5 rounded-full overflow-hidden">
                          <div className="bg-white h-full" style={{ width: `${goal.progress}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                  <button className="w-full mt-6 py-2 text-sm text-aura-muted hover:text-white flex items-center justify-center gap-1">
                    View all goals <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'timer' && (
            <motion.div 
              key="timer"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.05 }}
              className="flex flex-col items-center justify-center py-12"
            >
              <div className="flex items-center gap-4 mb-12 glass p-1 rounded-full">
                <button 
                  onClick={() => switchTimerMode('work')}
                  className={cn(
                    "px-6 py-2 rounded-full text-sm font-medium transition-all",
                    timerMode === 'work' ? "bg-white text-black" : "text-aura-muted hover:text-white"
                  )}
                >
                  Deep Work
                </button>
                <button 
                  onClick={() => switchTimerMode('break')}
                  className={cn(
                    "px-6 py-2 rounded-full text-sm font-medium transition-all",
                    timerMode === 'break' ? "bg-white text-black" : "text-aura-muted hover:text-white"
                  )}
                >
                  Restoration
                </button>
              </div>

              <div className="relative">
                <div className={cn(
                  "w-80 h-80 rounded-full border-4 flex flex-col items-center justify-center transition-all duration-500 timer-glow",
                  isActive ? "border-white" : "border-aura-border"
                )}>
                  <span className="text-xs uppercase tracking-[0.3em] text-aura-muted mb-2">
                    {timerMode === 'work' ? 'Focusing' : 'Resting'}
                  </span>
                  <span className="text-7xl font-mono font-light tracking-tighter">
                    {formatTime(timeLeft)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-8 mt-12">
                <button 
                  onClick={() => {
                    setIsActive(false);
                    setTimeLeft(timerMode === 'work' ? workDuration * 60 : breakDuration * 60);
                  }}
                  className="p-4 rounded-full glass text-aura-muted hover:text-white transition-all"
                >
                  <RotateCcw className="w-6 h-6" />
                </button>
                <button 
                  onClick={() => setIsActive(!isActive)}
                  className="w-20 h-20 rounded-full bg-white flex items-center justify-center text-black hover:scale-105 transition-all shadow-lg shadow-white/20"
                >
                  {isActive ? <Pause className="w-8 h-8 fill-current" /> : <Play className="w-8 h-8 fill-current ml-1" />}
                </button>
                <button className="p-4 rounded-full glass text-aura-muted hover:text-white transition-all">
                  <Settings className="w-6 h-6" />
                </button>
              </div>

              {/* Duration Controls */}
              <div className="mt-12 w-full max-w-xs space-y-6">
                <div className="space-y-3">
                  <div className="flex justify-between text-xs font-bold uppercase tracking-widest text-aura-muted">
                    <span>Work Duration</span>
                    <span className="text-white">{workDuration}m</span>
                  </div>
                  <input 
                    type="range"
                    min="1"
                    max="60"
                    value={workDuration}
                    onChange={(e) => {
                      const val = parseInt(e.target.value);
                      setWorkDuration(val);
                      if (!isActive && timerMode === 'work') setTimeLeft(val * 60);
                    }}
                    className="w-full h-1.5 bg-aura-border rounded-full appearance-none cursor-pointer accent-white"
                  />
                </div>
                <div className="space-y-3">
                  <div className="flex justify-between text-xs font-bold uppercase tracking-widest text-aura-muted">
                    <span>Break Duration</span>
                    <span className="text-white">{breakDuration}m</span>
                  </div>
                  <input 
                    type="range"
                    min="1"
                    max="30"
                    value={breakDuration}
                    onChange={(e) => {
                      const val = parseInt(e.target.value);
                      setBreakDuration(val);
                      if (!isActive && timerMode === 'break') setTimeLeft(val * 60);
                    }}
                    className="w-full h-1.5 bg-aura-border rounded-full appearance-none cursor-pointer accent-white"
                  />
                </div>
              </div>

              <div className="mt-16 max-w-md text-center">
                <h2 className="text-xl font-serif italic mb-4">
                  {timerMode === 'work' ? '"Focus is the new IQ."' : '"Rest is not idleness."'}
                </h2>
                <p className="text-aura-muted text-sm">
                  {timerMode === 'work' 
                    ? "Deep work blocks are designed to push your cognitive limits. Minimize distractions and let Aura handle the rest."
                    : "Your brain needs quiet periods to consolidate information and spark creativity. Enjoy your restoration."}
                </p>
              </div>
            </motion.div>
          )}

          {activeTab === 'goals' && (
            <motion.div 
              key="goals"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              <header>
                <h1 className="text-3xl font-serif font-bold">Long-term Vision</h1>
                <p className="text-aura-muted">Align your daily tasks with your million-dollar goals.</p>
              </header>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {goals.map(goal => (
                  <div key={goal.id} className="glass rounded-2xl p-6 hover:border-white/30 transition-all group">
                    <div className="flex items-start justify-between mb-4">
                      <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center">
                        <TargetIcon className="w-6 h-6 text-white" />
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-aura-muted bg-aura-border px-2 py-1 rounded">
                          Due {goal.deadline ? format(new Date(goal.deadline), 'MMM d, yyyy') : 'No date'}
                        </span>
                        <button 
                          onClick={() => deleteGoal(goal.id)}
                          className="p-1 text-aura-muted hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <h3 className="text-xl font-bold mb-2">{goal.title}</h3>
                    <p className="text-sm text-aura-muted mb-6 leading-relaxed">{goal.description}</p>
                    
                    <div className="space-y-4">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-aura-muted uppercase tracking-wider">Progress</span>
                        <span>{goal.progress}%</span>
                      </div>
                      <input 
                        type="range"
                        min="0"
                        max="100"
                        value={goal.progress}
                        onChange={(e) => updateGoalProgress(goal.id, parseInt(e.target.value))}
                        className="w-full h-1.5 bg-aura-border rounded-full appearance-none cursor-pointer accent-white"
                      />
                    </div>
                  </div>
                ))}

                <button 
                  onClick={() => setIsAddingGoal(true)}
                  className="border-2 border-dashed border-aura-border rounded-2xl p-6 flex flex-col items-center justify-center gap-3 text-aura-muted hover:text-white hover:border-white/50 transition-all group"
                >
                  <div className="w-10 h-10 rounded-full bg-aura-border flex items-center justify-center group-hover:bg-white/10 group-hover:text-white transition-all">
                    <Plus className="w-6 h-6" />
                  </div>
                  <span className="font-medium">Define New Goal</span>
                </button>
              </div>

              <div className="glass rounded-2xl p-8 flex items-center gap-8">
                <div className="w-20 h-20 rounded-full bg-white/5 flex items-center justify-center shrink-0">
                  <Trophy className="w-10 h-10 text-white" />
                </div>
                <div>
                  <h2 className="text-xl font-bold mb-1">Goal Alignment Score</h2>
                  <p className="text-aura-muted text-sm leading-relaxed">
                    Aura calculates your alignment based on how many daily tasks contribute to your long-term goals. 
                    You're currently at <span className="text-white font-bold">{alignmentScore}% alignment</span>.
                  </p>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Add Task Modal */}
      <AnimatePresence>
        {isAddingTask && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAddingTask(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-lg glass rounded-2xl p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-semibold">New Deep Work Task</h2>
                <button onClick={() => setIsAddingTask(false)} className="text-aura-muted hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <input 
                autoFocus
                type="text"
                placeholder="What's your focus?"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addTask()}
                className="w-full bg-aura-bg border border-aura-border rounded-xl px-4 py-3 text-lg focus:outline-none focus:border-white transition-all mb-4"
              />

              <div className="flex items-center gap-2 mb-4">
                {(['low', 'medium', 'high', 'urgent'] as const).map((p) => (
                  <button 
                    key={p}
                    onClick={() => setNewTaskPriority(p)}
                    className={cn(
                      "px-3 py-1 rounded-lg text-xs font-bold border transition-all capitalize",
                      newTaskPriority === p 
                        ? "bg-white text-black border-white"
                        : "bg-aura-border text-aura-muted border-transparent hover:border-aura-muted"
                    )}
                  >
                    {p}
                  </button>
                ))}
              </div>

              <div className="mb-6">
                <label className="text-[10px] text-aura-muted uppercase tracking-widest mb-1 block">Align with Goal (Optional)</label>
                <select 
                  value={newTaskGoalId}
                  onChange={(e) => setNewTaskGoalId(e.target.value)}
                  className="w-full bg-aura-bg border border-aura-border rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-white transition-all appearance-none"
                >
                  <option value="">No specific goal</option>
                  {goals.map(goal => (
                    <option key={goal.id} value={goal.id}>{goal.title}</option>
                  ))}
                </select>
              </div>

              <button 
                onClick={addTask}
                className="w-full bg-white text-black py-3 rounded-xl font-bold hover:bg-gray-200 transition-all"
              >
                Create Task
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* Add Goal Modal */}
      <AnimatePresence>
        {isAddingGoal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAddingGoal(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-lg glass rounded-2xl p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-semibold">Define New Goal</h2>
                <button onClick={() => setIsAddingGoal(false)} className="text-aura-muted hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="space-y-4">
                <div>
                  <label className="text-xs text-aura-muted uppercase tracking-widest mb-1 block">Title</label>
                  <input 
                    autoFocus
                    type="text"
                    placeholder="e.g. Launch Aura SaaS"
                    value={newGoalTitle}
                    onChange={(e) => setNewGoalTitle(e.target.value)}
                    className="w-full bg-aura-bg border border-aura-border rounded-xl px-4 py-3 focus:outline-none focus:border-white transition-all"
                  />
                </div>
                <div>
                  <label className="text-xs text-aura-muted uppercase tracking-widest mb-1 block">Description</label>
                  <textarea 
                    placeholder="What does success look like?"
                    value={newGoalDescription}
                    onChange={(e) => setNewGoalDescription(e.target.value)}
                    className="w-full bg-aura-bg border border-aura-border rounded-xl px-4 py-3 focus:outline-none focus:border-white transition-all h-24 resize-none"
                  />
                </div>
                <div>
                  <label className="text-xs text-aura-muted uppercase tracking-widest mb-1 block">Deadline</label>
                  <input 
                    type="date"
                    value={newGoalDeadline}
                    onChange={(e) => setNewGoalDeadline(e.target.value)}
                    className="w-full bg-aura-bg border border-aura-border rounded-xl px-4 py-3 focus:outline-none focus:border-white transition-all"
                  />
                </div>

                <button 
                  onClick={async () => {
                    await addGoal(newGoalTitle, newGoalDescription, newGoalDeadline);
                    setNewGoalTitle('');
                    setNewGoalDescription('');
                    setNewGoalDeadline('');
                    setIsAddingGoal(false);
                  }}
                  className="w-full bg-white text-black py-3 rounded-xl font-bold hover:bg-gray-200 transition-all"
                >
                  Create Goal
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
