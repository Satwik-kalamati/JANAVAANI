
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import HomeDashboard from './components/HomeDashboard';
import SchemeCategories from './components/SchemeCategories';
import RecommendedSchemes from './components/RecommendedSchemes';

function App() {
  return (
    <div className="min-h-screen bg-[#f8f9ff]">

      <Sidebar />

      <div className="ml-72">

        <Header />

        <main className="p-6">
          <HomeDashboard />
          <SchemeCategories />
          <RecommendedSchemes />
        </main>

      </div>

    </div>
  );
}

export default App;
