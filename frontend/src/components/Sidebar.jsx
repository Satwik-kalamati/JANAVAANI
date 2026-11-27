
import {
  House,
  Search,
  ClipboardCheck,
  FolderLock,
  Headset,
  Users,
  Languages
} from 'lucide-react';

function Sidebar() {
  const menuItems = [
    { name: "Home", icon: House },
    { name: "Explore Schemes", icon: Search },
    { name: "Applications & Eligibility", icon: ClipboardCheck },
    { name: "Documents & Locker", icon: FolderLock },
    { name: "Grievance Assistant", icon: Headset },
    { name: "Profile & Family", icon: Users }
  ];

  return (
    <aside className="fixed left-0 top-0 h-screen w-72 bg-white shadow-sm flex flex-col">

      {/* Brand */}
      <div className="bg-[#eff4ff] p-5">
        <h1 className="text-xl font-bold text-[#00635c]">
          JANAVAANI
        </h1>
        <p className="text-xs text-gray-600">
          జనవాణి • Public Service
        </p>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3">
        <p className="px-3 py-3 text-xs uppercase tracking-wider text-gray-500">
          Citizen Services
        </p>

        {menuItems.map((item, index) => (
          <button
            key={item.name}
            type="button"
            className={`flex items-center gap-3 w-full text-left px-4 py-3 mb-1 rounded-lg text-sm font-medium ${
              index === 0
                ? "bg-[#087e75] text-white"
                : "text-[#3e4947] hover:bg-[#dce9ff]"
            }`}
          >
            <item.icon size={20} className="shrink-0" />
            {item.name}
          </button>
        ))}
      </nav>

      {/* Language Selection */}
      <div className="p-4">
        <button className="flex items-center justify-center gap-3 w-full rounded-lg bg-[#eff4ff] p-3 text-sm">
          <Languages size={20} />
          English | తెలుగు
        </button>
      </div>

    </aside>
  );
}

export default Sidebar;
