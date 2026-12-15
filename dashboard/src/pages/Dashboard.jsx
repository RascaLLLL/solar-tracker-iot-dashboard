import DeviceCards from '../components/DeviceCards';
import UsageChart from '../components/UsageChart';
import ControlsPanel from '../components/ControlsPanel';
import LdrList from '../components/LdrList';
import PresetTiles from '../components/Presets';
import ClimatePanel from '../components/ClimatePanel';
import StatusPill from '../components/StatusPill';

export default function Dashboard() {
  return (
    <div className="dash">
      <section className="dash-left">
        <div className="page-head">
          <h1 className="page-title">My Devices</h1>
          <StatusPill />
        </div>
        <DeviceCards />
        <div className="row-2">
          <UsageChart />
          <ControlsPanel />
        </div>
        <div className="row-2">
          <LdrList />
          <PresetTiles />
        </div>
      </section>
      <ClimatePanel />
    </div>
  );
}
