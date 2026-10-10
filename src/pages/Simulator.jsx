import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { 
  Smartphone, 
  RotateCcw, 
  ExternalLink, 
  Maximize2, 
  Minimize2, 
  Radio, 
  Sparkles, 
  Info, 
  Check, 
  Copy, 
  ChefHat, 
  UserCheck, 
  CreditCard, 
  ShieldCheck, 
  UtensilsCrossed,
  ArrowRight
} from 'lucide-react';

export default function Simulator() {
  const [restaurants, setRestaurants] = useState([]);
  const [activeRestaurant, setActiveRestaurant] = useState({ id: 'bole', name: 'Bole Branch', slug: 'bole' });
  const [scale, setScale] = useState(1);
  const [isPitchMode, setIsPitchMode] = useState(false);
  const [showPitchGuide, setShowPitchGuide] = useState(false);
  const [copiedText, setCopiedText] = useState(null);
  const [tableNumber, setTableNumber] = useState('1');

  const [visibleFrames, setVisibleFrames] = useState({
    customer: true,
    waiter: true,
    kitchen: true,
    cashier: true,
    admin: true
  });

  const toggleFrame = (frameKey) => {
    setVisibleFrames(prev => ({ ...prev, [frameKey]: !prev[frameKey] }));
  };

  // Key state to force reload individual or all iframes
  const [deviceKeys, setDeviceKeys] = useState({
    customer: 0,
    waiter: 0,
    kitchen: 0,
    cashier: 0,
    admin: 0
  });

  const reloadDevice = (deviceKey) => {
    setDeviceKeys(prev => ({
      ...prev,
      [deviceKey]: prev[deviceKey] + 1
    }));
  };

  const reloadAll = () => {
    setDeviceKeys(prev => ({
      customer: prev.customer + 1,
      waiter: prev.waiter + 1,
      kitchen: prev.kitchen + 1,
      cashier: prev.cashier + 1,
      admin: prev.admin + 1
    }));
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      const docEl = document.documentElement;
      if (docEl.requestFullscreen) {
        docEl.requestFullscreen().catch(err => {
          console.error(`Error attempting to enable fullscreen: ${err.message}`);
        });
      } else if (docEl.webkitRequestFullscreen) {
        docEl.webkitRequestFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(err => {
          console.error(`Error attempting to exit fullscreen: ${err.message}`);
        });
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    }
  };

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsPitchMode(!!(document.fullscreenElement || document.webkitFullscreenElement));
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, []);

  useEffect(() => {
    async function fetchRestaurants() {
      try {
        const { data: restaurantList, error } = await supabase
          .from('restaurants')
          .select('id, name, slug')
          .order('name');

        if (!error && restaurantList && restaurantList.length > 0) {
          setRestaurants(restaurantList);
          const found = restaurantList.find(r => r.slug === 'bole' || r.id === 'bole') || restaurantList[0];
          setActiveRestaurant(found);
        }
      } catch (err) {
        console.error('Failed to load restaurants for simulator:', err);
      }
    }
    fetchRestaurants();
  }, []);

  const activeSlug = activeRestaurant?.slug || activeRestaurant?.id || 'bole';

  const copyToClipboard = (text, label) => {
    navigator.clipboard.writeText(text);
    setCopiedText(label);
    setTimeout(() => setCopiedText(null), 2000);
  };

  const devices = [
    {
      id: 'customer',
      title: 'Customer',
      subtitle: `Table ${tableNumber || '1'} Ordering`,
      badge: `Table ${tableNumber || '1'}`,
      badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
      icon: UtensilsCrossed,
      src: `/${activeSlug}/menu?table=${tableNumber || '1'}`,
      description: 'Browses digital menu, places table order, calls waiter',
      pin: null
    },
    {
      id: 'waiter',
      title: 'Waiter',
      subtitle: 'Floor Terminal',
      badge: 'Waitstaff',
      badgeColor: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
      icon: UserCheck,
      src: `/${activeSlug}/waiter`,
      description: 'Accepts orders, serves tables, marks orders ready',
      pin: 'Ahmed Yasir (No PIN)'
    },
    {
      id: 'kitchen',
      title: 'Kitchen',
      subtitle: 'KDS Display',
      badge: 'Live KDS',
      badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
      icon: ChefHat,
      src: `/${activeSlug}/kitchen`,
      description: 'Live order tickets, preparation timer, station sync',
      pin: 'q q (No PIN)'
    },
    {
      id: 'cashier',
      title: 'Cashier',
      subtitle: 'POS & Settlement',
      badge: 'Checkout',
      badgeColor: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
      icon: CreditCard,
      src: `/${activeSlug}/cashier`,
      description: 'Table bill settlement, cash & card split payments',
      pin: 'almaz s (No PIN)'
    },
    {
      id: 'admin',
      title: 'Admin',
      subtitle: 'Live Operations',
      badge: 'Management',
      badgeColor: 'bg-orange-500/20 text-orange-300 border-orange-500/30',
      icon: ShieldCheck,
      src: `/${activeSlug}/admin`,
      description: 'Live revenue counters, analytics, menu & staff editor',
      pin: '2244'
    }
  ];

  return (
    <div className="min-h-screen flex flex-col justify-center items-center overflow-x-auto overflow-y-hidden bg-slate-900 text-slate-100 font-sans select-none">
      {/* ========================================================================= */}
      {/* PRESENTATION HEADER */}
      {/* ========================================================================= */}
      {!isPitchMode && (
        <header className="w-full sticky top-0 z-50 bg-slate-950/80 backdrop-blur-md border-b border-slate-800/80 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 shadow-xl">
          {/* Brand & Ecosystem Title */}
          <div className="flex items-center gap-3.5">
            <div className="relative flex items-center justify-center w-10 h-10 rounded-2xl bg-gradient-to-tr from-orange-600 to-amber-500 text-white shadow-lg shadow-orange-500/20">
              <Radio className="w-5 h-5 animate-pulse" />
              <span className="absolute -top-1 -right-1 flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500 border-2 border-slate-950"></span>
              </span>
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-white flex items-center gap-2">
                  RMS Real-Time Ecosystem
                </h1>
                <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  Supabase WebSockets
                </span>
              </div>
              <p className="text-xs text-slate-400 font-medium">
                Multi-device synchronous role simulator for live sales demonstrations
              </p>
            </div>
          </div>

          {/* Action Controls */}
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            {/* Restaurant Branch Switcher Dropdown */}
            <div className="flex items-center gap-2 bg-stone-900/80 px-3 py-1.5 rounded-lg border border-stone-700 shadow-sm">
              <span className="text-xs text-stone-400 font-medium">Active Branch:</span>
              <select 
                value={activeRestaurant?.slug || activeRestaurant?.id || ''}
                onChange={(e) => {
                  const selected = restaurants.find(r => r.slug === e.target.value || r.id === e.target.value);
                  if (selected) {
                    setActiveRestaurant(selected);
                    reloadAll();
                  }
                }}
                className="bg-stone-800 text-white text-xs font-semibold px-2 py-1 rounded border border-stone-600 focus:outline-none cursor-pointer hover:border-stone-500 transition-colors"
              >
                {restaurants.length > 0 ? (
                  restaurants.map(r => (
                    <option key={r.id} value={r.slug || r.id}>
                      {r.name}
                    </option>
                  ))
                ) : (
                  <option value={activeRestaurant?.slug || activeRestaurant?.id || 'bole'}>
                    {activeRestaurant?.name || 'Bole Branch'}
                  </option>
                )}
              </select>
            </div>
            {/* Device Visibility Toggles */}
            <div className="flex items-center gap-2 bg-slate-800 p-1 rounded-lg flex-wrap">
              {Object.keys(visibleFrames).map(frame => (
                <button
                  key={frame}
                  onClick={() => toggleFrame(frame)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold capitalize transition-all ${
                    visibleFrames[frame]
                      ? 'bg-[#144734] text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-300 line-through decoration-slate-500/50'
                  }`}
                >
                  {frame}
                </button>
              ))}
            </div>

            {/* Quick-Select Scale Buttons */}
            <div className="flex items-center gap-2 bg-slate-800 p-1 rounded-lg">
              {[1, 0.8, 0.7, 0.6, 0.5].map(s => (
                <button
                  key={s}
                  onClick={() => setScale(s)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${
                    scale === s 
                      ? 'bg-[#144734] text-white shadow-sm' 
                      : 'text-slate-400 hover:text-white hover:bg-slate-700'
                  }`}
                >
                  {s}x
                </button>
              ))}
            </div>

            {/* Pitch Guide / Quick PINs Toggle */}
            <button
              onClick={() => setShowPitchGuide(prev => !prev)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all active:scale-95 ${
                showPitchGuide 
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' 
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
              }`}
              title="View quick presenter PINs and live demo script"
            >
              <Info className="w-4 h-4 text-amber-400" />
              <span className="hidden sm:inline">Pitch Credentials</span>
            </button>

            {/* Reload All Devices */}
            <button
              onClick={reloadAll}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-all active:scale-95"
              title="Refresh all 5 devices simultaneously"
            >
              <RotateCcw className="w-4 h-4 text-slate-400" />
              <span className="hidden sm:inline">Reload All</span>
            </button>

            {/* Fullscreen Toggle */}
            <button
              onClick={toggleFullscreen}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-all active:scale-95"
              title={isPitchMode ? 'Exit Fullscreen' : 'Enter Fullscreen Presentation Mode'}
            >
              {isPitchMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </header>
      )}

      {/* ========================================================================= */}
      {/* QUICK PITCH HELPER BANNER (Collapsible) */}
      {/* ========================================================================= */}
      {!isPitchMode && showPitchGuide && (
        <div className="w-full bg-slate-950/90 border-b border-slate-800 p-4 sm:p-5 transition-all animate-in fade-in slide-in-from-top-3">
          <div className="max-w-7xl mx-auto flex flex-col md:flex-row gap-6 items-start justify-between">
            {/* Left: Quick PINs */}
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Presenter Quick Logins & PINs
                </h3>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                  <div className="text-slate-400 font-medium mb-1">Customer (Device 1)</div>
                  <div className="font-bold text-emerald-400">Table 1 Pre-loaded</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                  <div className="text-slate-400 font-medium mb-1">Waiter (Device 2)</div>
                  <div className="font-bold text-blue-400">Select "Ahmed Yasir" (No PIN)</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                  <div className="text-slate-400 font-medium mb-1">Kitchen (Device 3)</div>
                  <div className="font-bold text-amber-400">Select "q q" (No PIN)</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between">
                  <div>
                    <div className="text-slate-400 font-medium mb-1">Admin (Device 5)</div>
                    <div className="font-bold text-orange-400 font-mono tracking-wider">PIN: 2244</div>
                  </div>
                  <button
                    onClick={() => copyToClipboard('2244', 'admin-pin')}
                    className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 ml-2"
                    title="Copy PIN 2244"
                  >
                    {copiedText === 'admin-pin' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            {/* Right: Live Presentation Pitch Flow Tip */}
            <div className="flex-1 bg-slate-900/60 p-3.5 rounded-2xl border border-slate-800/80 text-xs">
              <h4 className="font-bold text-slate-200 mb-1.5 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-orange-500"></span>
                The 60-Second Real-Time Pitch Demo
              </h4>
              <p className="text-slate-400 leading-relaxed">
                <span className="text-slate-200 font-semibold">1.</span> On <span className="text-emerald-400 font-medium">Customer</span>, add dishes and place an order.
                <ArrowRight className="inline w-3 h-3 mx-1 text-slate-500" />
                <span className="text-slate-200 font-semibold">2.</span> Watch it appear instantly on <span className="text-amber-400 font-medium">Kitchen KDS</span> & <span className="text-blue-400 font-medium">Waiter</span>.
                <ArrowRight className="inline w-3 h-3 mx-1 text-slate-500" />
                <span className="text-slate-200 font-semibold">3.</span> Mark order ready in Kitchen, collect bill in <span className="text-purple-400 font-medium">Cashier</span>.
                <ArrowRight className="inline w-3 h-3 mx-1 text-slate-500" />
                <span className="text-slate-200 font-semibold">4.</span> Notice <span className="text-orange-400 font-medium">Admin Dashboard</span> revenue increase live without page refresh!
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5-DEVICE MOBILE SIMULATOR CANVAS */}
      {/* ========================================================================= */}
      <main className="flex-1 flex items-center justify-center w-full my-auto">
        <div 
          className="flex items-center justify-center gap-6 transition-transform duration-200 origin-center shrink-0"
          style={{ transform: `scale(${scale})` }}
        >
          {devices.map((device, index) => {
            const Icon = device.icon;
            if (!visibleFrames[device.id]) return null;

            return (
              <div key={device.id} className="flex flex-col items-center shrink-0 transition-all duration-300">
                {/* Device Title & Role Header */}
                <div className="w-[320px] mb-3 px-2 flex items-center justify-between">
                  {device.id === 'customer' ? (
                    <div className="flex items-center justify-between w-full px-2 mb-2 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-white">Customer</span>
                        <div className="flex items-center gap-1 bg-slate-800/80 border border-slate-700 rounded-md px-1.5 py-0.5">
                          <span className="text-[10px] text-slate-400 font-semibold">T:</span>
                          <input
                            type="text"
                            value={tableNumber}
                            onChange={(e) => setTableNumber(e.target.value.replace(/[^0-9a-zA-Z]/g, ''))}
                            className="w-8 bg-transparent text-emerald-400 font-bold text-[11px] outline-none text-center"
                            placeholder="1"
                          />
                        </div>
                      </div>
                      <span className="text-[10px] text-slate-500 font-mono">/{activeSlug}/menu?table={tableNumber || '1'}</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-slate-800 text-slate-300 border border-slate-700/60 shadow-xs">
                          <Icon className="w-4 h-4 text-orange-400" />
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-bold text-white tracking-tight">
                              {device.title}
                            </span>
                            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${device.badgeColor}`}>
                              {device.badge}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 font-mono">
                            {device.src}
                          </p>
                        </div>
                      </div>

                      {/* Device Header Actions */}
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => reloadDevice(device.id)}
                          className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition active:scale-95"
                          title={`Reload ${device.title} frame`}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                        <a
                          href={device.src}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition active:scale-95"
                          title={`Open ${device.title} in new tab`}
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </>
                  )}
                </div>

                {/* ============================================================= */}
                {/* DEVICE FRAME: Rounded iPhone Mockup */}
                {/* w-[320px] h-[650px] rounded-[40px] border-[8px] border-slate-800 */}
                {/* ============================================================= */}
                <div className="w-[320px] h-[650px] rounded-[40px] border-[8px] border-slate-800 shadow-2xl overflow-hidden relative shrink-0 bg-white">
                  {/* Top Notch / Dynamic Island */}
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 w-28 h-4 bg-slate-800 rounded-b-xl z-20 pointer-events-none flex items-center justify-center gap-2 shadow-sm">
                    {/* Speaker Slit */}
                    <div className="w-8 h-1 bg-slate-900/90 rounded-full"></div>
                    {/* Camera Lens */}
                    <div className="w-2 h-2 bg-slate-900/90 rounded-full border border-slate-800"></div>
                  </div>

                  {/* Bottom Home Indicator Bar */}
                  <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 w-28 h-1 bg-slate-800/40 rounded-full z-20 pointer-events-none backdrop-blur-xs"></div>

                  {/* The Embedded Iframe */}
                  {device.id === 'customer' ? (
                    <iframe
                      key={`${activeSlug}-${deviceKeys[device.id]}-${tableNumber}`}
                      src={`/${activeSlug}/menu?table=${tableNumber || '1'}`}
                      className="w-full h-full border-none bg-white"
                      title="Customer View"
                      loading="eager"
                      allow="clipboard-write; auto-play"
                    />
                  ) : (
                    <iframe 
                      key={`${activeSlug}-${deviceKeys[device.id]}`}
                      src={device.src} 
                      title={`${device.title} View`}
                      className="w-full h-full border-none bg-white"
                      loading="eager"
                      allow="clipboard-write; auto-play"
                    />
                  )}
                </div>

                {/* Bottom Helper Info Pill */}
                <div className="w-[320px] mt-2.5 px-3 py-1.5 rounded-xl bg-slate-950/40 border border-slate-800/50 text-[11px] text-slate-400 text-center flex items-center justify-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                  <span>{device.description}</span>
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
