import React, { useState } from 'react';
import type { VitalSnapshot } from '../shared/types';

interface VitalsTrendChartProps {
  vitals: VitalSnapshot[];
}

export const VitalsTrendChart: React.FC<VitalsTrendChartProps> = ({ vitals }) => {
  const [selectedIndex, setSelectedIndex] = useState<number>(Math.max(0, vitals.length - 1));

  if (!vitals || vitals.length === 0) {
    return (
      <div className="p-6 bg-white border border-slate-200 rounded-xl text-sm text-slate-500">
        No vital sign measurements recorded yet.
      </div>
    );
  }

  const sorted = [...vitals].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[Math.min(selectedIndex, sorted.length - 1)] ?? sorted[sorted.length - 1];

  const width = 560;
  const height = 180;
  const padX = 36;
  const padY = 24;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const minVal = 55;
  const maxVal = 155;

  const getX = (idx: number) =>
    sorted.length === 1 ? padX + plotW / 2 : padX + (idx / (sorted.length - 1)) * plotW;

  const getY = (val: number) => {
    const clamped = Math.max(minVal, Math.min(maxVal, val));
    return padY + plotH - ((clamped - minVal) / (maxVal - minVal)) * plotH;
  };

  const makePath = (accessor: (v: VitalSnapshot) => number) =>
    sorted
      .map((v, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(accessor(v)).toFixed(1)}`)
      .join(' ');

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900">
            Clinical Vitals Trajectory
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Select a measurement point to inspect blood pressure and pulse on that date
          </p>
        </div>

        <div className="flex items-center gap-5 text-xs text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-teal-700 inline-block" />
            Systolic
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-slate-500 inline-block" />
            Diastolic
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-amber-600 inline-block" />
            Heart Rate
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-8">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto overflow-visible"
            role="img"
            aria-label="Blood pressure and heart rate trend chart"
          >
            {[70, 100, 130].map((tick) => {
              const y = getY(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padX}
                    y1={y}
                    x2={width - padX}
                    y2={y}
                    stroke="#E2E8F0"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padX - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-slate-400 text-[10px] font-mono"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            <path
              d={makePath((v) => v.systolic)}
              fill="none"
              stroke="#0F766E"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path
              d={makePath((v) => v.diastolic)}
              fill="none"
              stroke="#64748B"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d={makePath((v) => v.heartRate)}
              fill="none"
              stroke="#D97706"
              strokeWidth="2"
              strokeDasharray="4 3"
              strokeLinecap="round"
            />

            {sorted.map((point, idx) => {
              const cx = getX(idx);
              const isSelected = idx === Math.min(selectedIndex, sorted.length - 1);
              return (
                <g key={`${point.date}-${idx}`}>
                  <circle
                    cx={cx}
                    cy={getY(point.systolic)}
                    r={isSelected ? 5.5 : 4}
                    fill={isSelected ? '#0F766E' : '#FFFFFF'}
                    stroke="#0F766E"
                    strokeWidth="2"
                  />
                  <circle
                    cx={cx}
                    cy={getY(point.diastolic)}
                    r={isSelected ? 4.5 : 3.5}
                    fill="#FFFFFF"
                    stroke="#64748B"
                    strokeWidth="2"
                  />
                  <circle
                    cx={cx}
                    cy={getY(point.heartRate)}
                    r={isSelected ? 4.5 : 3.5}
                    fill="#FFFFFF"
                    stroke="#D97706"
                    strokeWidth="2"
                  />
                  <text
                    x={cx}
                    y={height - 4}
                    textAnchor="middle"
                    className={`text-[10px] font-mono ${
                      isSelected ? 'fill-teal-800 font-semibold' : 'fill-slate-400'
                    }`}
                  >
                    {point.date.slice(5)}
                  </text>
                  <rect
                    x={cx - 18}
                    y={0}
                    width={36}
                    height={height}
                    fill="transparent"
                    className="cursor-pointer"
                    onClick={() => setSelectedIndex(idx)}
                  />
                </g>
              );
            })}
          </svg>
        </div>

        <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-100 pt-4 lg:pt-0 lg:pl-5 space-y-3">
          <div className="text-xs text-slate-500 font-mono tabular-nums">
            Reading Date · {latest.date}
          </div>
          <div className="grid grid-cols-3 lg:grid-cols-1 gap-3">
            <div>
              <div className="text-xs text-slate-500">Blood Pressure</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900">
                {latest.systolic}/{latest.diastolic}{' '}
                <span className="text-xs font-normal text-slate-500">mmHg</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Resting Heart Rate</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900">
                {latest.heartRate}{' '}
                <span className="text-xs font-normal text-slate-500">bpm</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Body Temperature</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900">
                {latest.temperatureC.toFixed(1)}{' '}
                <span className="text-xs font-normal text-slate-500">°C</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
