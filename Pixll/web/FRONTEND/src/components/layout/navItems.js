import { LayoutDashboard, MessageCircle, Pill, UserRound, CalendarCheck, HeartHandshake } from "lucide-react";

export const elderNav = [
  { name: "Today", path: "/elder/today", icon: LayoutDashboard },
  { name: "Medicines", path: "/elder/medicines", icon: Pill },
  { name: "Assistant", path: "/elder/assistant", icon: MessageCircle },
  { name: "History", path: "/elder/history", icon: CalendarCheck },
  { name: "Profile", path: "/profile", icon: UserRound },
];

export const caregiverNav = [
  { name: "Family", path: "/caregiver/dashboard", icon: HeartHandshake },
  { name: "Profile", path: "/profile", icon: UserRound },
];

export const pageTitles = {
  "/elder/today": "Today",
  "/elder/medicines": "Medicines",
  "/elder/medicines/new": "Add a medicine",
  "/elder/history": "History",
  "/elder/assistant": "Assistant",
  "/caregiver/dashboard": "Family",
  "/profile": "Profile",
};
