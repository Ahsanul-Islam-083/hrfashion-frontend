const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface Product {
  _id: string;
  title: string;
  shortDescription: string;
  fullDescription: string;
  price: number;
  category: string;
  images: string[];
  stock: number;
  rating: number;
  sizes: string[];
  colors: string[];
  featured: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductsResponse {
  products: Product[];
  total: number;
  page: number;
  totalPages: number;
}

export interface Job {
  _id: string;
  title: string;
  department: string;
  location: string;
  type: string;
  description: string;
  requirements: string[];
  ageMin?: number;
  ageMax?: number;
  status: string;
  postedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface JobsResponse {
  jobs: Job[];
  total: number;
  page: number;
  totalPages: number;
}

export interface Application {
  _id: string;
  jobId: string;
  userId: string;
  applicantName: string;
  email: string;
  phone: string;
  applicantAge?: number;
  resumeUrl: string;
  coverLetter?: string;
  status: "pending" | "accepted" | "rejected";
  appliedAt: string;
  reviewedAt?: string;
  job?: Job;
  jobTitle?: string;
}

export interface WishlistItem {
  _id: string;
  userId: string;
  productId: string;
  addedAt: string;
  product?: Product; // Populated from backend
}

export interface Review {
  _id: string;
  productId: string;
  userId: string;
  userName: string;
  userImage?: string;
  content: string;
  rating?: number;
  parentId: string | null;
  likes: string[];
  createdAt: string;
  replies?: Review[];
}

export interface ReviewsResponse {
  reviews: Review[];
  averageRating: number;
}

export interface Service {
  _id: string;
  title: string;
  description: string;
  icon: string;
  order: number;
  createdAt: string;
  updatedAt: string;
}


export const fetchProducts = async (params: URLSearchParams | string): Promise<ProductsResponse> => {
  const query = typeof params === "string" ? params : params.toString();
  const res = await fetch(`${API_URL}/api/products?${query}`);
  if (!res.ok) throw new Error("Failed to fetch products");
  return res.json();
};

export const fetchProductById = async (id: string): Promise<Product | null> => {
  const res = await fetch(`${API_URL}/api/products/${id}`, { next: { revalidate: 60 } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch product");
  return res.json();
};

export const fetchJobs = async (params: URLSearchParams | string): Promise<JobsResponse> => {
  const query = typeof params === "string" ? params : params.toString();
  const res = await fetch(`${API_URL}/api/careers?${query}`);
  if (!res.ok) throw new Error("Failed to fetch jobs");
  return res.json();
};

export const fetchJobById = async (id: string): Promise<Job | null> => {
  const res = await fetch(`${API_URL}/api/careers/${id}`, { next: { revalidate: 60 } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch job");
  return res.json();
};

export const fetchMyApplications = async (token: string): Promise<Application[]> => {
  const res = await fetch(`${API_URL}/api/applications/mine`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });
  if (!res.ok) throw new Error("Failed to fetch applications");
  return res.json();
};

export const fetchWishlist = async (token: string): Promise<{ items: WishlistItem[] }> => {
  const res = await fetch(`${API_URL}/api/wishlist`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });
  if (!res.ok) throw new Error("Failed to fetch wishlist");
  return res.json();
};

export const removeFromWishlist = async (productId: string, token: string): Promise<void> => {
  const res = await fetch(`${API_URL}/api/wishlist/${productId}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`
    }
  });
  if (!res.ok) throw new Error("Failed to remove from wishlist");
};

export const addToWishlist = async (productId: string, token: string): Promise<WishlistItem> => {
  const res = await fetch(`${API_URL}/api/wishlist`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ productId })
  });
  if (!res.ok) throw new Error("Failed to add to wishlist");
  return res.json();
};

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
  image?: string;
  createdAt: string;
}

export interface UsersResponse {
  users: AdminUser[];
  total: number;
  page: number;
  totalPages: number;
}

export interface ApplicationsResponse {
  applications: Application[];
  total: number;
  page: number;
  totalPages: number;
}

export interface AnalyticsOverview {
  totalProducts: number;
  totalJobs: number;
  openJobs: number;
  totalApplications: number;
  pendingApplications: number;
  totalUsers: number;
  applicationsByStatus: { pending: number; accepted: number; rejected: number };
  recentApplications: (Application & { jobTitle?: string })[];
}

const authFetch = (url: string, token: string, init?: RequestInit) =>
  fetch(url, { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(init?.headers ?? {}) } });

export const fetchAnalyticsOverview = async (token: string): Promise<AnalyticsOverview> => {
  const res = await authFetch(`${API_URL}/api/analytics/overview`, token);
  if (!res.ok) throw new Error("Failed to fetch analytics");
  return res.json();
};

export const createProduct = async (data: Partial<Product>, token: string): Promise<Product> => {
  const res = await authFetch(`${API_URL}/api/products`, token, { method: "POST", body: JSON.stringify(data) });
  if (!res.ok) throw new Error("Failed to create product");
  return res.json();
};

export const updateProduct = async (id: string, data: Partial<Product>, token: string): Promise<Product> => {
  const res = await authFetch(`${API_URL}/api/products/${id}`, token, { method: "PUT", body: JSON.stringify(data) });
  if (!res.ok) throw new Error("Failed to update product");
  return res.json();
};

export const deleteProduct = async (id: string, token: string): Promise<void> => {
  const res = await authFetch(`${API_URL}/api/products/${id}`, token, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to delete product");
};

export const fetchCareersAdmin = async (token: string, params?: string): Promise<JobsResponse> => {
  const res = await authFetch(`${API_URL}/api/careers?status=all&limit=100${params ? `&${params}` : ""}`, token);
  if (!res.ok) throw new Error("Failed to fetch careers");
  return res.json();
};

export const createJob = async (data: Partial<Job>, token: string): Promise<Job> => {
  const res = await authFetch(`${API_URL}/api/careers`, token, { method: "POST", body: JSON.stringify(data) });
  if (!res.ok) throw new Error("Failed to create job");
  return res.json();
};

export const updateJob = async (id: string, data: Partial<Job>, token: string): Promise<Job> => {
  const res = await authFetch(`${API_URL}/api/careers/${id}`, token, { method: "PUT", body: JSON.stringify(data) });
  if (!res.ok) throw new Error("Failed to update job");
  return res.json();
};

export const deleteJob = async (id: string, token: string): Promise<void> => {
  const res = await authFetch(`${API_URL}/api/careers/${id}`, token, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to delete job");
};

export const fetchApplicationsAdmin = async (token: string, params?: string): Promise<ApplicationsResponse> => {
  const res = await authFetch(`${API_URL}/api/applications?limit=50${params ? `&${params}` : ""}`, token);
  if (!res.ok) throw new Error("Failed to fetch applications");
  return res.json();
};

export const updateApplicationStatus = async (id: string, status: string, token: string): Promise<Application> => {
  const res = await authFetch(`${API_URL}/api/applications/${id}/status`, token, { method: "PUT", body: JSON.stringify({ status }) });
  if (!res.ok) throw new Error("Failed to update application status");
  return res.json();
};

export const fetchUsers = async (token: string, params?: string): Promise<UsersResponse> => {
  const res = await authFetch(`${API_URL}/api/users?${params ?? ""}`, token);
  if (!res.ok) throw new Error("Failed to fetch users");
  return res.json();
};

export const updateUserRole = async (id: string, role: string, token: string): Promise<AdminUser> => {
  const res = await authFetch(`${API_URL}/api/users/${id}/role`, token, { method: "PUT", body: JSON.stringify({ role }) });
  if (!res.ok) throw new Error("Failed to update user role");
  return res.json();
};

export const deleteUser = async (id: string, token: string): Promise<void> => {
  const res = await authFetch(`${API_URL}/api/users/${id}`, token, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to delete user");
};

export const submitApplication = async (
  data: { jobId: string; applicantName: string; email: string; phone: string; applicantAge: number; resumeUrl: string; coverLetter?: string },
  token?: string
): Promise<Application> => {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${API_URL}/api/applications`, {
    method: "POST",
    headers,
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as any).error || "Failed to submit application");
  }
  return res.json();
};

export const fetchProductReviews = async (productId: string): Promise<ReviewsResponse> => {
  const res = await fetch(`${API_URL}/api/products/${productId}/reviews`);
  if (!res.ok) throw new Error("Failed to fetch reviews");
  return res.json();
};

export const createReview = async (
  productId: string,
  data: { content: string; rating?: number; parentId?: string },
  token: string
): Promise<Review> => {
  const res = await authFetch(`${API_URL}/api/products/${productId}/reviews`, token, {
    method: "POST",
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as any).error || "Failed to create review");
  }
  return res.json();
};

export const toggleReviewLike = async (id: string, token: string): Promise<Review> => {
  const res = await authFetch(`${API_URL}/api/reviews/${id}/like`, token, { method: "PUT" });
  if (!res.ok) throw new Error("Failed to toggle like");
  return res.json();
};

export const updateReview = async (
  id: string,
  data: { content?: string; rating?: number },
  token: string
): Promise<Review> => {
  const res = await authFetch(`${API_URL}/api/reviews/${id}`, token, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as any).error || "Failed to update review");
  }
  return res.json();
};


export const deleteReview = async (id: string, token: string): Promise<void> => {
  const res = await authFetch(`${API_URL}/api/reviews/${id}`, token, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to delete review");
};

export const fetchServices = async (): Promise<Service[]> => {
  const res = await fetch(`${API_URL}/api/services`);
  if (!res.ok) throw new Error("Failed to fetch services");
  return res.json();
};

export const createService = async (data: Omit<Service, "_id" | "createdAt" | "updatedAt">, token: string): Promise<Service> => {
  const res = await authFetch(`${API_URL}/api/services`, token, { method: "POST", body: JSON.stringify(data) });
  if (!res.ok) throw new Error("Failed to create service");
  return res.json();
};

export const updateService = async (id: string, data: Partial<Service>, token: string): Promise<Service> => {
  const res = await authFetch(`${API_URL}/api/services/${id}`, token, { method: "PUT", body: JSON.stringify(data) });
  if (!res.ok) throw new Error("Failed to update service");
  return res.json();
};

export const deleteService = async (id: string, token: string): Promise<void> => {
  const res = await authFetch(`${API_URL}/api/services/${id}`, token, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to delete service");
};

export interface TeamMember {
  _id: string;
  name: string;
  designation: string;
  description: string;
  image: string;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export const fetchTeam = async (): Promise<TeamMember[]> => {
  const res = await fetch(`${API_URL}/api/team`);
  if (!res.ok) throw new Error("Failed to fetch team members");
  return res.json();
};

export const createTeamMember = async (data: Omit<TeamMember, "_id" | "createdAt" | "updatedAt">, token: string): Promise<TeamMember> => {
  const res = await authFetch(`${API_URL}/api/team`, token, { method: "POST", body: JSON.stringify(data) });
  if (!res.ok) throw new Error("Failed to create team member");
  return res.json();
};

export const updateTeamMember = async (id: string, data: Partial<TeamMember>, token: string): Promise<TeamMember> => {
  const res = await authFetch(`${API_URL}/api/team/${id}`, token, { method: "PUT", body: JSON.stringify(data) });
  if (!res.ok) throw new Error("Failed to update team member");
  return res.json();
};

export const deleteTeamMember = async (id: string, token: string): Promise<void> => {
  const res = await authFetch(`${API_URL}/api/team/${id}`, token, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to delete team member");
};

export interface ChatMessage {
  _id: string;
  userId: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  sessionId?: string;
}

export const fetchChatHistory = async (token: string): Promise<{ messages: ChatMessage[] }> => {
  const res = await authFetch(`${API_URL}/api/ai/chat/history`, token);
  if (!res.ok) throw new Error("Failed to fetch chat history");
  return res.json();
};

export const sendChatMessage = async (message: string, token: string): Promise<{ reply: string }> => {
  const res = await authFetch(`${API_URL}/api/ai/chat`, token, {
    method: "POST",
    body: JSON.stringify({ message }),
  });
  if (!res.ok) throw new Error("Failed to send message");
  return res.json();
};

export interface Interview {
  _id: string;
  applicationId: string;
  jobId: string;
  userId: string;
  questions: { id: string; question: string; category: "interpersonal" | "skill" }[];
  answers: { questionId: string; answer: string }[];
  status: "pending" | "in_progress" | "completed";
  score: number | null;
  feedback: string | null;
  securityEvents?: InterviewSecurityEvent[];
  createdAt: string;
  completedAt?: string;
  jobTitle?: string;
  applicantName?: string;
  email?: string;
}

export type InterviewSecurityEventType = "screenshot_shortcut" | "window_blur" | "visibility_hidden";

export interface InterviewSecurityEvent {
  type: InterviewSecurityEventType;
  firstDetectedAt: string;
  lastDetectedAt: string;
  attemptCount: number;
}

export const generateInterview = async (applicationId: string, token: string): Promise<Interview> => {
  const res = await authFetch(`${API_URL}/api/interviews/generate`, token, {
    method: "POST",
    body: JSON.stringify({ applicationId }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to generate interview");
  }
  return res.json();
};

export const submitInterview = async (
  interviewId: string,
  answers: { questionId: string; answer: string }[],
  token: string
): Promise<Interview> => {
  const res = await authFetch(`${API_URL}/api/interviews/${interviewId}/submit`, token, {
    method: "POST",
    body: JSON.stringify({ answers }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to submit interview");
  }
  return res.json();
};

export const recordInterviewSecurityEvent = async (
  interviewId: string,
  eventType: InterviewSecurityEventType,
  token: string
): Promise<{ recorded: boolean }> => {
  const res = await authFetch(`${API_URL}/api/interviews/${interviewId}/security-events`, token, {
    method: "POST",
    body: JSON.stringify({ eventType }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to record interview activity");
  }
  return res.json();
};

export const fetchMyInterviews = async (token: string): Promise<{ interviews: Interview[] }> => {
  const res = await authFetch(`${API_URL}/api/interviews/mine`, token);
  if (!res.ok) throw new Error("Failed to fetch interviews");
  return res.json();
};

export const fetchInterviewByApplication = async (applicationId: string, token: string): Promise<Interview | null> => {
  const res = await authFetch(`${API_URL}/api/interviews/application/${applicationId}`, token);
  if (!res.ok) throw new Error("Failed to fetch interview");
  return res.json();
};

export const fetchInterviewsAdmin = async (token: string, statusFilter?: string): Promise<{ interviews: Interview[] }> => {
  const params = statusFilter ? `?status=${statusFilter}` : "";
  const res = await authFetch(`${API_URL}/api/interviews${params}`, token);
  if (!res.ok) throw new Error("Failed to fetch interviews");
  return res.json();
};

export const fetchRecommendations = async (token: string): Promise<{ recommendations: { product: Product, reason: string }[], reason?: "empty_wishlist" }> => {
  const res = await authFetch(`${API_URL}/api/recommendations`, token);
  if (!res.ok) throw new Error("Failed to fetch recommendations");
  return res.json();
};
