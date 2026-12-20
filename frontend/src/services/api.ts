
import axios from "axios";
import type {
  TripCreateRequest,
  TripDetails,
  TripListItem,
  UserProfile,
} from "../types/trip";

export const AUTH_TOKEN_KEY = "routeguard.authToken";

export const api = axios.create({
  baseURL:
    import.meta.env.VITE_API_BASE_URL ??
    "http://127.0.0.1:8000/api",

  headers: {
    "Content-Type": "application/json",
  },

  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = typeof window === "undefined"
    ? null
    : localStorage.getItem(AUTH_TOKEN_KEY);
  if (token) {
    config.headers.set("Authorization", `Token ${token}`);
  }
  return config;
});

export const authApi = {
  register: async (data: {
    username: string;
    email: string;
    password: string;
  }) => {
    const response = await api.post<{
      token: string;
      user: UserProfile;
    }>("/auth/register/", data);
    return response.data;
  },

  login: async (data: { identifier: string; password: string }) => {
    const response = await api.post<{
      token: string;
      user: UserProfile;
    }>("/auth/login/", data);
    return response.data;
  },

  getCurrentUser: async () => {
    const response = await api.get<UserProfile>("/auth/me/");
    return response.data;
  },

  logout: async () => {
    await api.post("/auth/logout/");
  },
};

export const tripApi = {
  getTrips: async () => {
    const response = await api.get<TripListItem[]>("/trips/");
    return response.data;
  },

  createTrip: async (data: TripCreateRequest) => {
    const response = await api.post<TripDetails>("/trips/", data);
    return response.data;
  },

  getTrip: async (id: number) => {
    const response = await api.get<TripDetails>(`/trips/${id}/`);
    return response.data;
  },

  deleteTrip: async (id: number) => {
    await api.delete(`/trips/${id}/delete/`);
  },
};
