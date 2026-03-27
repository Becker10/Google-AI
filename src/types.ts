export interface Task {
  id: string;
  title: string;
  description?: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'todo' | 'in-progress' | 'completed';
  dueDate?: string;
  createdAt: string;
  tags: string[];
  estimatedMinutes?: number;
  goalId?: string;
}

export interface Goal {
  id: string;
  title: string;
  description: string;
  deadline: string;
  progress: number;
  createdAt: string;
}

export interface UserProfile {
  name: string;
  focusScore: number;
  dailyGoal: number;
  completedTasks: number;
}
