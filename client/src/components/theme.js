import { Drama, Laugh, Laptop, Music2, Sparkles, Trophy } from 'lucide-react';

export const CATEGORIES = ['Music', 'Comedy', 'Tech', 'Sports', 'Theatre', 'Other'];

const THEMES = {
  Music: { gradient: 'from-fuchsia-500 via-purple-600 to-indigo-700', icon: Music2 },
  Comedy: { gradient: 'from-amber-400 via-orange-500 to-rose-500', icon: Laugh },
  Tech: { gradient: 'from-cyan-400 via-sky-500 to-blue-700', icon: Laptop },
  Sports: { gradient: 'from-emerald-400 via-teal-500 to-cyan-700', icon: Trophy },
  Theatre: { gradient: 'from-rose-500 via-red-600 to-purple-800', icon: Drama },
  Other: { gradient: 'from-slate-500 via-slate-600 to-slate-800', icon: Sparkles },
};

export const themeFor = (category) => THEMES[category] || THEMES.Other;
