
import { Search, Mic, Bell, CircleUserRound } from 'lucide-react';

function Header() {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 bg-[#f8f9ff] px-6 py-4 shadow-sm">

      {/* Welcome Section */}
      <div>
        <p className="text-xs text-[#3e4947]">
          Welcome, Citizen
        </p>
        <h2 className="text-lg font-semibold text-[#0d1c2e]">
          National Citizen Portal
        </h2>
      </div>

      {/* Search Bar */}
      <div className="relative flex-1 min-w-40 max-w-xl">
        <Search
          size={20}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
        />

        <input
          type="text"
          placeholder="Search schemes..."
          aria-label="Search schemes"
          className="w-full rounded-xl bg-white pl-10 pr-4 py-3 text-sm shadow-sm outline-none focus:ring-2 focus:ring-[#00635c]"
        />
      </div>

      {/* Voice Assist */}
      <button
        type="button"
        className="flex items-center gap-2 rounded-xl bg-[#874800] px-4 py-3 text-sm font-semibold text-white"
      >
        <Mic size={18} />
        Voice Assist
      </button>

      {/* Notifications and Profile */}
      <div className="flex items-center gap-4 text-[#00635c]">
        <button type="button" aria-label="Notifications">
          <Bell size={22} />
        </button>

        <button type="button" aria-label="Profile">
          <CircleUserRound size={28} />
        </button>
      </div>

    </header>
  );
}

export default Header;
