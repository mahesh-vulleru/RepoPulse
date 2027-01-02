export type ProjectStatus = 'Planning' | 'In Progress' | 'Completed' | 'On Hold';
export type ProjectPriority = 'Low' | 'Medium' | 'High' | 'Critical';
export type TaskStatus = 'Pending' | 'In Progress' | 'Completed';

export interface ProjectOutputFile {
  _id: string;
  originalName: string;
  mimeType: string;
  size: number;
  version?: number;
  uploadedBy: string;
  uploadedAt: string;
}

export interface Project {
  _id: string;
  name: string;
  creator: string;
  createdById?: string;
  assignedMemberIds?: string[];
  updatedBy?: string;
  githubUrl: string;
  defaultBranch?: string;
  category?: string;
  description?: string;
  priority?: ProjectPriority;
  techStack?: string[];
  startDate: string;
  endDate?: string | null;
  completionDate?: string;
  localFolderModifiedAt?: string;
  notes?: string;
  status: ProjectStatus;
  progress?: number;
  archived?: boolean;
  outputFiles?: ProjectOutputFile[];
  createdAt?: string;
  updatedAt?: string;
}

export interface TaskItem {
  _id: string;
  projectId: string;
  title: string;
  assignee?: string;
  status: TaskStatus;
  dueDate?: string;
  createdBy: string;
  attachments?: ProjectOutputFile[];
  createdAt?: string;
}

export interface MilestoneItem {
  _id: string;
  projectId: string;
  title: string;
  dueDate: string;
  completed: boolean;
  createdBy: string;
  createdAt?: string;
}

export interface CommentItem {
  _id: string;
  projectId: string;
  parentId?: string | null;
  authorId: string;
  authorName: string;
  text: string;
  mentions?: string[];
  createdAt: string;
  updatedAt?: string;
}

export interface NotificationItem {
  _id: string;
  recipient?: string;
  title: string;
  message: string;
  type: string;
  read: boolean;
  projectId?: string;
  createdAt: string;
}

export interface TeamMember {
  _id: string;
  name: string;
  email: string;
  role: 'Admin' | 'Member';
  avatar?: string;
}

export interface Activity {
  _id: string;
  text: string;
  actor: string;
  projectId?: string;
  createdAt: string;
  type?: string;
}

export interface DashboardStats {
  totalProjects: number;
  inProgress: number;
  completed: number;
  notStarted?: number;
  onHold?: number;
  overdue?: number;
  createdToday?: number;
  createdThisMonth?: number;
  completedThisMonth?: number;
  teamMembers: number;
}
