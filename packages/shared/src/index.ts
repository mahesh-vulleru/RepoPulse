export type ProjectStatus = 'Planning' | 'In Progress' | 'Completed' | 'On Hold';
export interface Project { _id: string; name: string; creator: string; githubUrl: string; startDate: string; endDate: string; status: ProjectStatus; createdAt?: string; }
export interface TeamMember { _id: string; name: string; email: string; role: 'Admin' | 'Member'; avatar?: string; }
export interface Activity { _id: string; text: string; actor: string; createdAt: string; type?: string; }
export interface DashboardStats { totalProjects: number; inProgress: number; completed: number; teamMembers: number; }
