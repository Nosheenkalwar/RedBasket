import type { ReactNode } from 'react';
import { ArcElement, BarElement, CategoryScale, Chart as ChartJS, Filler, Legend, LinearScale, LineElement, PointElement, Tooltip } from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Tooltip, Legend, Filler);
ChartJS.defaults.font.family = 'Figtree, system-ui, sans-serif';
ChartJS.defaults.color = '#5F5853';

export const CHERRY = '#810100';
const PALETTE = ['#810100', '#C0504D', '#E8A39C', '#2B2625', '#8C7B74', '#D9A441', '#3D5870', '#2E6B45'];
const money = (v: number | string) => 'Rs. ' + Number(v).toLocaleString('en-US');
const grid = { color: '#EDE6E0' };

export function LineChart({ labels, data, label, isMoney = true }: { labels: string[]; data: number[]; label: string; isMoney?: boolean }) {
  return (
    <Line data={{ labels, datasets: [{ label, data, borderColor: CHERRY, backgroundColor: 'rgba(129,1,0,0.08)', fill: true, tension: 0.3, pointRadius: 2.5 }] }}
      options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => (isMoney ? money(c.parsed.y ?? 0) : String(c.parsed.y)) } } },
        scales: { x: { grid: { display: false } }, y: { beginAtZero: true, grid, ticks: { callback: (v) => (isMoney ? money(v) : v) } } } }} />
  );
}

export function BarChart({ labels, data, label, isMoney = false, horizontal = false }: { labels: string[]; data: number[]; label: string; isMoney?: boolean; horizontal?: boolean }) {
  return (
    <Bar data={{ labels, datasets: [{ label, data, backgroundColor: CHERRY, borderRadius: 4, maxBarThickness: 28 }] }}
      options={{ indexAxis: horizontal ? 'y' : 'x', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => (isMoney ? money(horizontal ? c.parsed.x ?? 0 : c.parsed.y ?? 0) : String(horizontal ? c.parsed.x : c.parsed.y)) } } },
        scales: { x: { grid: horizontal ? grid : { display: false }, beginAtZero: true }, y: { grid: horizontal ? { display: false } : grid, beginAtZero: true } } }} />
  );
}

export function DonutChart({ labels, data }: { labels: string[]; data: number[] }) {
  return (
    <Doughnut data={{ labels, datasets: [{ data, backgroundColor: PALETTE, borderWidth: 2, borderColor: '#FFFDF8' }] }}
      options={{ responsive: true, maintainAspectRatio: false, cutout: '62%', plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, padding: 12 } } } }} />
  );
}

export const ChartBox = ({ title, children, h = 260 }: { title: string; children: ReactNode; h?: number }) => (
  <div className="rounded-xl border-[1.5px] border-line bg-card p-4">
    <h4 className="mb-3 font-bold">{title}</h4>
    <div style={{ height: h }}>{children}</div>
  </div>
);
