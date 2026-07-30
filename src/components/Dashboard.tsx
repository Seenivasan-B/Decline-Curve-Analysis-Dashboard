import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  ComposedChart,
  Line,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Cell
} from 'recharts';
import { Activity, Droplet, TrendingDown, Settings, Info, Sun, Moon, X, Upload, LineChart, RefreshCw, AlertCircle, ClipboardPaste } from 'lucide-react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { calculateRate, calculateCumulative, autoFitArps, ArpsParams, DeclineType } from '../utils/arpsModels';
import { wellDatasets, WellDataset, WellDataPoint } from '../data/mockWellData';

export default function Dashboard() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [showInfo, setShowInfo] = useState(false);
  const [showUploadError, setShowUploadError] = useState(false);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [isLogScale, setIsLogScale] = useState(false);
  
  const [customDatasets, setCustomDatasets] = useState<WellDataset[]>([]);
  const allDatasets = useMemo(() => [...wellDatasets, ...customDatasets], [customDatasets]);

  const [selectedWellId, setSelectedWellId] = useState(wellDatasets[0].id);
  const selectedWell = useMemo(() => allDatasets.find(w => w.id === selectedWellId) || allDatasets[0], [selectedWellId, allDatasets]);

  const [currentData, setCurrentData] = useState<WellDataPoint[]>([]);
  const [params, setParams] = useState<ArpsParams>(selectedWell.recommendedParams);
  const [declineType, setDeclineType] = useState<DeclineType>(selectedWell.recommendedType);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fetch or set data when a new well is selected
  useEffect(() => {
    if (selectedWell.data) {
      // Custom uploaded dataset already has data in memory
      setCurrentData(selectedWell.data);
      // For custom data, we should also auto-fit initially to give a good starting point
      if (selectedWell.id.startsWith('custom-')) {
        const fit = autoFitArps(selectedWell.data, selectedWell.recommendedType);
        setParams(fit.params);
        setDeclineType(fit.type);
      } else {
        // If it's a predefined dataset that somehow has data already, run autofit
        const fit = autoFitArps(selectedWell.data, selectedWell.recommendedType);
        setParams(fit.params);
        setDeclineType(fit.type);
      }
    } else {
      // Predefined dataset needs to be fetched from public/data
      fetch(`/data/${selectedWell.id}.csv`)
        .then(res => res.text())
        .then(csv => {
          Papa.parse(csv, {
            header: true,
            dynamicTyping: true,
            skipEmptyLines: true,
            complete: (results) => {
              const parsed = results.data.map((row: any) => ({
                month: Number(row.month),
                actual: row.actual !== '' && row.actual !== null && row.actual !== undefined ? Number(row.actual) : null
              })).filter(d => !isNaN(d.month));
              setCurrentData(parsed);
              
              // Run the auto-fit algorithm on load so the preliminary results 
              // perfectly match what happens when the user clicks "Auto-Fit"
              const fit = autoFitArps(parsed, selectedWell.recommendedType);
              setParams(fit.params);
              setDeclineType(fit.type);
            }
          });
        })
        .catch(err => console.error("Failed to load CSV", err));
    }
  }, [selectedWell]);

  const parseNumericValue = (val: any): number => {
    if (typeof val === 'number') return val;
    if (typeof val === 'string') {
      const cleanStr = val.replace(/,/g, '').replace(/"/g, '').replace(/\s/g, '').trim();
      if (cleanStr === '') return NaN;
      return Number(cleanStr);
    }
    return NaN;
  };

  const processUploadedData = (fileName: string, rawData: any[]) => {
    if (rawData.length === 0) {
      setShowUploadError(true);
      return;
    }

    let extractedData: { rawTime: any, actual: number }[] = [];

    if (Array.isArray(rawData[0])) {
      let startIndex = 0;
      if (rawData.length > 0 && rawData[0].some((val: any) => typeof val === 'string' && isNaN(parseNumericValue(val)) && isNaN(Date.parse(val)))) {
        startIndex = 1;
      }

      for (let i = startIndex; i < rawData.length; i++) {
        const row = rawData[i];
        if (!Array.isArray(row)) continue;
        const validValues = row.filter(val => val !== null && val !== undefined && val !== '');
        if (validValues.length >= 2) {
          extractedData.push({ rawTime: validValues[0], actual: parseNumericValue(validValues[1]) });
        }
      }
    } else {
      extractedData = rawData.map((row: any, index) => {
        const keys = Object.keys(row);
        const validKeys = keys.filter(k => row[k] !== null && row[k] !== undefined && row[k] !== '');
        if (validKeys.length >= 2) {
          return { rawTime: row[validKeys[0]], actual: parseNumericValue(row[validKeys[1]]) };
        } else {
          const timeKey = keys.find(k => k.toLowerCase().match(/time|date|month|day|year/));
          const rateKey = keys.find(k => k.toLowerCase().match(/rate|prod|actual/));
          if (timeKey && rateKey) {
            return { rawTime: row[timeKey], actual: parseNumericValue(row[rateKey]) };
          }
        }
        return null;
      }).filter(Boolean) as { rawTime: any, actual: number }[];
    }

    let parsedData: WellDataPoint[] = [];
    let timeUnit: 'Days' | 'Months' | 'Years' = 'Months';
    let isDateBased = false;

    const firstTime = extractedData.find(d => d.rawTime !== null && d.rawTime !== '')?.rawTime;
    
    if (firstTime instanceof Date) {
      isDateBased = true;
    } else if (typeof firstTime === 'string' && isNaN(parseNumericValue(firstTime))) {
      const parsedDate = Date.parse(firstTime);
      if (!isNaN(parsedDate) && firstTime.match(/[-/a-zA-Z]/)) {
        isDateBased = true;
      }
    } else if (typeof firstTime === 'number' && firstTime > 30000 && firstTime < 80000) {
      isDateBased = true; // Excel serial date heuristic
    }

    if (isDateBased) {
      const withDates = extractedData.map(d => {
        let ts = NaN;
        if (d.rawTime instanceof Date) {
          ts = d.rawTime.getTime();
        } else if (typeof d.rawTime === 'string') {
          ts = Date.parse(d.rawTime);
        } else if (typeof d.rawTime === 'number') {
          if (d.rawTime > 30000 && d.rawTime < 80000) {
            ts = Math.round((d.rawTime - 25569) * 86400 * 1000);
          } else {
            ts = d.rawTime;
          }
        }
        return { ...d, ts };
      }).filter(d => !isNaN(d.ts) && !isNaN(d.actual));

      withDates.sort((a, b) => a.ts - b.ts);

      if (withDates.length > 0) {
        const t0 = withDates[0].ts;
        const maxDiffDays = (withDates[withDates.length - 1].ts - t0) / (1000 * 60 * 60 * 24);
        
        let divisor = 30.4375;
        if (maxDiffDays > 730 && (withDates.length < maxDiffDays / 30)) {
          timeUnit = 'Years';
          divisor = 365.25;
        } else if (maxDiffDays > 0 && maxDiffDays < 60) {
          timeUnit = 'Days';
          divisor = 1;
        } else {
          timeUnit = 'Months';
          divisor = 30.4375;
        }

        parsedData = withDates.map(d => ({
          month: Math.round(((d.ts - t0) / (1000 * 60 * 60 * 24)) / divisor * 10) / 10 + 1, // Start at 1
          actual: d.actual,
          excluded: false
        }));
      }
    } else {
      parsedData = extractedData.map((d, i) => {
        const num = parseNumericValue(d.rawTime);
        return {
          month: isNaN(num) ? i + 1 : num,
          actual: isNaN(d.actual) ? null : d.actual,
          excluded: false
        };
      }).filter(d => d.actual !== null);
      parsedData.sort((a, b) => a.month - b.month);
    }

    if (parsedData.length === 0) {
      setShowUploadError(true);
      return;
    }

    const maxRate = Math.max(...parsedData.map(d => d.actual || 0));

    const newDataset: WellDataset = {
      id: `custom-${Date.now()}`,
      name: fileName.replace(/\.[^/.]+$/, ""), // Remove extension
      description: 'Custom uploaded dataset',
      recommendedType: 'exponential',
      recommendedParams: { qi: maxRate > 0 ? Math.ceil(maxRate) : 1000, Di: 0.1, b: 0 },
      data: parsedData,
      timeUnit: timeUnit
    };

    setCustomDatasets(prev => [...prev, newDataset]);
    setSelectedWellId(newDataset.id);
  };

  // Handle File Upload (CSV or XLSX)
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const fileExtension = file.name.split('.').pop()?.toLowerCase();

    if (fileExtension === 'csv') {
      Papa.parse(file, {
        header: false, // Parse as array of arrays to handle empty columns easily
        dynamicTyping: false,
        skipEmptyLines: true,
        complete: (results) => {
          processUploadedData(file.name, results.data);
        },
        error: () => {
          setShowUploadError(true);
        }
      });
    } else if (fileExtension === 'xlsx' || fileExtension === 'xls') {
      try {
        const data = await file.arrayBuffer();
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        // Convert to array of arrays
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: null });
        processUploadedData(file.name, jsonData);
      } catch (error) {
        console.error("Error parsing Excel file:", error);
        setShowUploadError(true);
      }
    } else {
      setShowUploadError(true);
    }
    
    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Handle Paste Data Modal Open
  const handlePasteDataClick = () => {
    setPasteText('');
    setShowPasteModal(true);
  };

  // Process Pasted Text
  const processPastedText = () => {
    if (!pasteText || pasteText.trim() === '') {
      setShowPasteModal(false);
      return;
    }
    
    const delimiter = pasteText.includes('\t') ? '\t' : undefined;
    
    Papa.parse(pasteText, {
      header: false, // Parse as array of arrays
      dynamicTyping: false,
      skipEmptyLines: true,
      delimiter: delimiter,
      complete: (results) => {
        processUploadedData(`Pasted Data ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`, results.data);
        setShowPasteModal(false);
      },
      error: () => {
        setShowPasteModal(false);
        setShowUploadError(true);
      }
    });
  };

  const handlePointClick = (data: any) => {
    const month = data?.payload?.month ?? data?.month;
    if (month !== undefined) {
      setCurrentData(prev => prev.map(d => 
        d.month === month ? { ...d, excluded: !d.excluded } : d
      ));
    }
  };

  const resetExcluded = () => {
    setCurrentData(prev => prev.map(d => ({ ...d, excluded: false })));
  };

  // Generate chart data combining actuals and forecast
  const chartData = useMemo(() => {
    return currentData.map((d) => {
      const forecast = calculateRate(d.month, params, declineType);
      return {
        ...d,
        // For log scale, we cannot plot 0 or negative values.
        actual: isLogScale && d.actual !== null && d.actual <= 0 ? null : d.actual,
        forecast: isLogScale ? Math.max(0.1, forecast) : Math.max(0, forecast)
      };
    });
  }, [currentData, params, declineType, isLogScale]);

  // Calculate KPIs
  const lastHistoricalMonth = currentData.reduce((max, d) => d.actual !== null ? Math.max(max, d.month) : max, 0);
  const currentRate = currentData.find(d => d.month === lastHistoricalMonth)?.actual || 0;
  const forecastCurrentRate = calculateRate(lastHistoricalMonth, params, declineType);
  
  const maxMonth = currentData.length > 0 ? currentData[currentData.length - 1].month : 60;
  const eur = calculateCumulative(maxMonth, params, declineType);

  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');

  return (
    <div className={theme === 'dark' ? 'dark' : ''}>
      <div className="min-h-screen bg-gray-50 dark:bg-[#0a0a0a] text-gray-900 dark:text-gray-200 font-sans p-4 md:p-6 transition-colors duration-200">
        <div className="max-w-7xl mx-auto space-y-6">
          
          {/* Header */}
          <header className="flex flex-col md:flex-row md:justify-between md:items-center pb-4 border-b border-gray-200 dark:border-gray-800 gap-4">
            <div>
              <h1 className="text-2xl font-semibold text-gray-900 dark:text-white tracking-tight">Decline Curve Analysis Dashboard</h1>
              <p className="text-sm text-gray-500 mt-1">Interactive decline curve analysis</p>
            </div>
            <div className="flex items-center space-x-3">
              <button 
                onClick={() => setShowInfo(true)}
                className="p-2 text-gray-500 hover:text-emerald-600 dark:hover:text-emerald-400 bg-gray-200 dark:bg-gray-800 rounded-full transition-colors"
                title="Information & Parameters"
              >
                <Info className="w-5 h-5" />
              </button>
              <button 
                onClick={toggleTheme}
                className="p-2 text-gray-500 hover:text-emerald-600 dark:hover:text-emerald-400 bg-gray-200 dark:bg-gray-800 rounded-full transition-colors"
                title="Toggle Theme"
              >
                {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
              </button>
              <span className="px-3 py-1 bg-emerald-100 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-xs font-medium rounded-full border border-emerald-200 dark:border-emerald-500/20">
                Live Prototype
              </span>
            </div>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            
            {/* Sidebar Controls */}
            <div className="lg:col-span-1 space-y-6">
              
              {/* Dataset Selector & Upload */}
              <div className="bg-white dark:bg-[#141414] border border-gray-200 dark:border-gray-800 rounded-xl p-5 shadow-sm dark:shadow-none transition-colors">
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-2 uppercase tracking-wider">Select Dataset</label>
                    <select 
                      value={selectedWellId}
                      onChange={(e) => setSelectedWellId(e.target.value)}
                      className="w-full bg-gray-50 dark:bg-[#0a0a0a] border border-gray-300 dark:border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-emerald-500 dark:focus:border-emerald-500 transition-colors"
                    >
                      {customDatasets.length > 0 && (
                        <optgroup label="Uploaded Data">
                          {customDatasets.map(w => (
                            <option key={w.id} value={w.id}>{w.name}</option>
                          ))}
                        </optgroup>
                      )}
                      <optgroup label="Sample Datasets">
                        {wellDatasets.map(w => (
                          <option key={w.id} value={w.id}>{w.name}</option>
                        ))}
                      </optgroup>
                    </select>
                  </div>
                  
                  {/* Upload Button */}
                  <button 
                    onClick={() => fileInputRef.current?.click()}
                    className="p-2 h-[38px] flex items-center justify-center bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg transition-colors shadow-sm"
                    title="Upload CSV or Excel Data"
                  >
                    <Upload className="w-4 h-4" />
                  </button>
                  <input 
                    type="file" 
                    accept=".csv, .xlsx, .xls" 
                    ref={fileInputRef} 
                    onChange={handleFileUpload} 
                    className="hidden" 
                  />
                  
                  {/* Paste Button */}
                  <button 
                    onClick={handlePasteDataClick}
                    className="p-2 h-[38px] flex items-center justify-center bg-blue-500 hover:bg-blue-600 text-white rounded-lg transition-colors shadow-sm"
                    title="Paste Data from Clipboard"
                  >
                    <ClipboardPaste className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Model Parameters */}
              <div className="bg-white dark:bg-[#141414] border border-gray-200 dark:border-gray-800 rounded-xl p-5 shadow-sm dark:shadow-none transition-colors">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center space-x-2">
                    <Settings className="w-4 h-4 text-gray-400" />
                    <h2 className="text-sm font-semibold text-gray-900 dark:text-white uppercase tracking-wider">Model Parameters</h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={resetExcluded}
                      className="p-1.5 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors"
                      title="Reset Excluded Points"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={() => {
                        // Pass the currently selected declineType to force the fit to that model
                        const bestFit = autoFitArps(currentData, declineType);
                        setParams(bestFit.params);
                        // We don't need to setDeclineType here because it's already fixed
                      }}
                      className="px-3 py-1 text-xs font-medium bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 rounded hover:bg-emerald-200 dark:hover:bg-emerald-500/30 transition-colors"
                    >
                      Auto-Fit ({declineType})
                    </button>
                  </div>
                </div>
                
                <div className="space-y-5">
                  {/* Model Type */}
                  <div>
                    <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-2 uppercase tracking-wider">Decline Type</label>
                    <select 
                      value={declineType}
                      onChange={(e) => setDeclineType(e.target.value as DeclineType)}
                      className="w-full bg-gray-50 dark:bg-[#0a0a0a] border border-gray-300 dark:border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-emerald-500 transition-colors"
                    >
                      <option value="exponential">Exponential (b=0)</option>
                      <option value="hyperbolic">Hyperbolic (0&lt;b&lt;1)</option>
                      <option value="harmonic">Harmonic (b=1)</option>
                    </select>
                  </div>

                  {/* Initial Rate (qi) */}
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Initial Rate (qi)</label>
                      <div className="flex items-center text-xs text-emerald-600 dark:text-emerald-400 font-mono">
                        <input
                          type="number"
                          min="10" max="10000" step="10"
                          value={params.qi === 0 ? '' : params.qi}
                          onChange={(e) => {
                            if (e.target.value === '') { setParams({...params, qi: 0}); return; }
                            let val = parseFloat(e.target.value);
                            if (!isNaN(val)) setParams({...params, qi: Math.min(10000, val)});
                          }}
                          onBlur={() => setParams({...params, qi: Math.max(10, params.qi)})}
                          className="w-20 bg-transparent text-right outline-none border-b border-gray-200 dark:border-gray-700 hover:border-emerald-400 focus:border-emerald-500 mr-1 px-1 transition-colors"
                        />
                        <span>bbl/d</span>
                      </div>
                    </div>
                    <input 
                      type="range" 
                      min="10" max="10000" step="10"
                      value={params.qi}
                      onChange={(e) => setParams({...params, qi: parseFloat(e.target.value)})}
                      className="w-full accent-emerald-500"
                    />
                  </div>

                  {/* Initial Decline (Di) */}
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Initial Decline (Di)</label>
                      <div className="flex items-center text-xs text-emerald-600 dark:text-emerald-400 font-mono">
                        <input
                          type="number"
                          min="0.01" max="0.8" step="0.01"
                          value={params.Di === 0 ? '' : Number(params.Di).toString()}
                          onChange={(e) => {
                            if (e.target.value === '') { setParams({...params, Di: 0}); return; }
                            let val = parseFloat(e.target.value);
                            if (!isNaN(val)) setParams({...params, Di: Math.min(0.8, val)});
                          }}
                          onBlur={() => setParams({...params, Di: Math.max(0.01, params.Di)})}
                          className="w-20 bg-transparent text-right outline-none border-b border-gray-200 dark:border-gray-700 hover:border-emerald-400 focus:border-emerald-500 mr-1 px-1 transition-colors"
                        />
                        <span>/mo</span>
                      </div>
                    </div>
                    <input 
                      type="range" 
                      min="0.01" max="0.8" step="0.01"
                      value={params.Di}
                      onChange={(e) => setParams({...params, Di: parseFloat(e.target.value)})}
                      className="w-full accent-emerald-500"
                    />
                  </div>

                  {/* b-factor */}
                  <div className={declineType !== 'hyperbolic' ? 'opacity-50 pointer-events-none' : ''}>
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">b-factor</label>
                      <div className="flex items-center text-xs text-emerald-600 dark:text-emerald-400 font-mono">
                        <input
                          type="number"
                          min="0.01" max="1.0" step="0.01"
                          value={params.b === 0 ? '' : Number(params.b).toString()}
                          onChange={(e) => {
                            if (e.target.value === '') { setParams({...params, b: 0}); return; }
                            let val = parseFloat(e.target.value);
                            if (!isNaN(val)) setParams({...params, b: Math.min(1.0, val)});
                          }}
                          onBlur={() => setParams({...params, b: Math.max(0.01, params.b)})}
                          className="w-20 bg-transparent text-right outline-none border-b border-gray-200 dark:border-gray-700 hover:border-emerald-400 focus:border-emerald-500 px-1 transition-colors"
                        />
                      </div>
                    </div>
                    <input 
                      type="range" 
                      min="0.01" max="1.0" step="0.01"
                      value={params.b}
                      onChange={(e) => setParams({...params, b: parseFloat(e.target.value)})}
                      className="w-full accent-emerald-500"
                    />
                  </div>
                </div>
              </div>

              {/* KPI Cards */}
              <div className="grid grid-cols-1 gap-4">
                <div className="bg-white dark:bg-[#141414] border border-gray-200 dark:border-gray-800 rounded-xl p-4 flex items-center space-x-4 shadow-sm dark:shadow-none transition-colors">
                  <div className="p-3 bg-emerald-100 dark:bg-emerald-500/10 rounded-lg">
                    <Activity className="w-5 h-5 text-emerald-600 dark:text-emerald-500" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Current Rate (Mo {lastHistoricalMonth})</p>
                    <p className="text-lg font-semibold text-gray-900 dark:text-white font-mono">{currentRate.toFixed(0)} <span className="text-xs text-gray-500 font-sans">bbl/d</span></p>
                  </div>
                </div>

                <div className="bg-white dark:bg-[#141414] border border-gray-200 dark:border-gray-800 rounded-xl p-4 flex items-center space-x-4 shadow-sm dark:shadow-none transition-colors">
                  <div className="p-3 bg-blue-100 dark:bg-blue-500/10 rounded-lg">
                    <Droplet className="w-5 h-5 text-blue-600 dark:text-blue-500" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Est. Ultimate Recovery</p>
                    <p className="text-lg font-semibold text-gray-900 dark:text-white font-mono">{(eur / 1000).toFixed(1)}k <span className="text-xs text-gray-500 font-sans">bbl</span></p>
                  </div>
                </div>
              </div>
            </div>

            {/* Main Chart Area */}
            <div className="lg:col-span-3">
              <div className="bg-white dark:bg-[#141414] border border-gray-200 dark:border-gray-800 rounded-xl p-6 h-full min-h-[500px] flex flex-col shadow-sm dark:shadow-none transition-colors">
                
                <div className="flex justify-between items-center mb-6">
                  <div>
                    <h2 className="text-sm font-semibold text-gray-900 dark:text-white uppercase tracking-wider">Production History & Forecast</h2>
                    <p className="text-xs text-gray-500 mt-1">💡 Click on data points to exclude/include them from the fit.</p>
                  </div>
                  
                  {/* Log Scale Toggle */}
                  <button 
                    onClick={() => setIsLogScale(!isLogScale)}
                    className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      isLogScale 
                        ? 'bg-emerald-100 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400' 
                        : 'bg-gray-50 dark:bg-[#0a0a0a] border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                    }`}
                  >
                    <LineChart className="w-4 h-4" />
                    {isLogScale ? 'Semi-Log Plot' : 'Regular Plot'}
                  </button>
                </div>

                <div className="flex-1 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={chartData} margin={{ top: 10, right: 30, left: 10, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#2a2a2a' : '#e5e7eb'} vertical={false} />
                      <XAxis 
                        dataKey="month" 
                        stroke={theme === 'dark' ? '#666' : '#9ca3af'} 
                        tick={{ fill: theme === 'dark' ? '#666' : '#6b7280', fontSize: 12 }}
                        tickLine={false}
                        axisLine={false}
                        label={{ value: 'Time (Months)', position: 'insideBottom', offset: -15, fill: theme === 'dark' ? '#666' : '#6b7280', fontSize: 12 }}
                      />
                      <YAxis 
                        scale={isLogScale ? 'log' : 'auto'}
                        domain={isLogScale ? [1, 'auto'] : [0, 'auto']}
                        allowDataOverflow={true}
                        stroke={theme === 'dark' ? '#666' : '#9ca3af'} 
                        tick={{ fill: theme === 'dark' ? '#666' : '#6b7280', fontSize: 12, fontFamily: 'monospace' }}
                        tickLine={false}
                        axisLine={false}
                        label={{ value: 'Production Rate (bbl/d)', angle: -90, position: 'insideLeft', offset: -5, fill: theme === 'dark' ? '#666' : '#6b7280', fontSize: 12 }}
                      />
                      <Tooltip 
                        contentStyle={{ 
                          backgroundColor: theme === 'dark' ? '#0a0a0a' : '#ffffff', 
                          border: `1px solid ${theme === 'dark' ? '#333' : '#e5e7eb'}`, 
                          borderRadius: '8px',
                          color: theme === 'dark' ? '#e5e7eb' : '#111827'
                        }}
                        itemStyle={{ fontFamily: 'monospace' }}
                        labelStyle={{ color: theme === 'dark' ? '#888' : '#6b7280', marginBottom: '4px' }}
                      />
                      <Legend wrapperStyle={{ paddingTop: '20px' }} />
                      
                      {/* Actual Data (Scatter) - GREEN */}
                      <Scatter 
                        name="Actual Production" 
                        dataKey="actual" 
                        line={false}
                        shape="circle"
                        onClick={handlePointClick}
                        cursor="pointer"
                      >
                        {chartData.map((entry, index) => (
                          <Cell 
                            key={`cell-${index}`} 
                            fill={entry.excluded ? (theme === 'dark' ? '#4b5563' : '#d1d5db') : '#22c55e'} 
                          />
                        ))}
                      </Scatter>
                      
                      {/* Forecast Curve (Line) - RED */}
                      <Line 
                        type="monotone" 
                        name="Arps Forecast Curve" 
                        dataKey="forecast" 
                        stroke="#ef4444" // Red
                        strokeWidth={3}
                        dot={false}
                        activeDot={{ r: 6, fill: '#ef4444', stroke: theme === 'dark' ? '#0a0a0a' : '#ffffff', strokeWidth: 2 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

          </div>
        </div>

        {/* Info Modal */}
        {showInfo && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="bg-white dark:bg-[#141414] border border-gray-200 dark:border-gray-800 rounded-2xl p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                  <Info className="w-6 h-6 text-emerald-500" />
                  Understanding Decline Curve Analysis
                </h2>
                <button onClick={() => setShowInfo(false)} className="p-2 text-gray-500 hover:text-gray-900 dark:hover:text-white rounded-full bg-gray-100 dark:bg-gray-800">
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="space-y-6 text-sm text-gray-700 dark:text-gray-300">
                <section>
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">What is Arps Decline Curve?</h3>
                  <p className="leading-relaxed">
                    Arps decline curve analysis is a method used in the oil and gas industry to predict future production of a well based on its historical production data. It relies on empirical mathematical equations to model how the flow rate decreases over time as reservoir pressure depletes.
                  </p>
                </section>

                <section>
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">Key Parameters</h3>
                  <ul className="space-y-3">
                    <li className="bg-gray-50 dark:bg-[#0a0a0a] p-3 rounded-lg border border-gray-100 dark:border-gray-800">
                      <strong className="text-emerald-600 dark:text-emerald-400 font-mono text-base block mb-1">q_i (Initial Rate)</strong>
                      The starting production rate of the well at time zero, typically measured in barrels per day (bbl/d).
                    </li>
                    <li className="bg-gray-50 dark:bg-[#0a0a0a] p-3 rounded-lg border border-gray-100 dark:border-gray-800">
                      <strong className="text-emerald-600 dark:text-emerald-400 font-mono text-base block mb-1">D_i (Initial Decline Rate)</strong>
                      The rate at which production drops initially. A higher D_i means the well's production falls off very quickly in the early months.
                    </li>
                    <li className="bg-gray-50 dark:bg-[#0a0a0a] p-3 rounded-lg border border-gray-100 dark:border-gray-800">
                      <strong className="text-emerald-600 dark:text-emerald-400 font-mono text-base block mb-1">b (Decline Exponent / b-factor)</strong>
                      Controls the "curvature" or the tail of the decline. It determines how the decline rate itself slows down over time.
                    </li>
                  </ul>
                </section>

                <section>
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">Decline Models</h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="border border-gray-200 dark:border-gray-700 p-4 rounded-xl">
                      <h4 className="font-bold text-gray-900 dark:text-white mb-1">Exponential</h4>
                      <p className="text-xs text-emerald-600 dark:text-emerald-400 font-mono mb-2">b = 0</p>
                      <p className="text-xs">Decline rate is constant. Typical for conventional reservoirs with boundary-dominated flow.</p>
                    </div>
                    <div className="border border-gray-200 dark:border-gray-700 p-4 rounded-xl">
                      <h4 className="font-bold text-gray-900 dark:text-white mb-1">Hyperbolic</h4>
                      <p className="text-xs text-emerald-600 dark:text-emerald-400 font-mono mb-2">0 &lt; b &lt; 1</p>
                      <p className="text-xs">Decline rate slows over time. Common for conventional reservoirs with solution gas drive.</p>
                    </div>
                    <div className="border border-gray-200 dark:border-gray-700 p-4 rounded-xl">
                      <h4 className="font-bold text-gray-900 dark:text-white mb-1">Harmonic</h4>
                      <p className="text-xs text-emerald-600 dark:text-emerald-400 font-mono mb-2">b = 1</p>
                      <p className="text-xs">A specific case of hyperbolic decline. Often seen in reservoirs with strong water drive or gravity drainage.</p>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </div>
        )}

        {/* Upload Error Modal */}
        {showUploadError && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="bg-white dark:bg-[#141414] border border-red-200 dark:border-red-900/50 rounded-2xl p-6 max-w-md w-full shadow-2xl">
              <div className="flex justify-between items-start mb-4">
                <div className="flex items-center gap-3 text-red-600 dark:text-red-500">
                  <AlertCircle className="w-6 h-6" />
                  <h2 className="text-lg font-bold">Invalid Data Format</h2>
                </div>
                <button onClick={() => setShowUploadError(false)} className="p-1 text-gray-500 hover:text-gray-900 dark:hover:text-white rounded-full bg-gray-100 dark:bg-gray-800">
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="space-y-4 text-sm text-gray-700 dark:text-gray-300">
                <p>We couldn't process the uploaded file. Please ensure your file meets the following requirements:</p>
                
                <div className="bg-gray-50 dark:bg-[#0a0a0a] p-4 rounded-lg border border-gray-200 dark:border-gray-800 font-mono text-xs">
                  <p className="font-bold text-gray-900 dark:text-gray-100 mb-2">Expected Format (.csv, .xlsx, or Pasted Text):</p>
                  <ul className="list-disc pl-4 space-y-1">
                    <li><strong>Column 1:</strong> Time or Date (must be numeric, e.g., Month 1, 2, 3)</li>
                    <li><strong>Column 2:</strong> Production Rate (numeric)</li>
                  </ul>
                  <p className="mt-3 text-gray-500 italic">Note: Empty columns between data are automatically ignored. The parser looks for the first two columns containing numbers.</p>
                </div>
                
                <button 
                  onClick={() => setShowUploadError(false)}
                  className="w-full py-2 bg-gray-900 dark:bg-white text-white dark:text-gray-900 font-medium rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors"
                >
                  Got it
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Paste Modal */}
        {showPasteModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="bg-white dark:bg-[#141414] border border-gray-200 dark:border-gray-800 rounded-2xl p-6 max-w-2xl w-full shadow-2xl flex flex-col h-[60vh]">
              <div className="flex justify-between items-start mb-4">
                <div className="flex items-center gap-3 text-gray-900 dark:text-white">
                  <ClipboardPaste className="w-6 h-6 text-blue-500" />
                  <h2 className="text-lg font-bold">Paste Data</h2>
                </div>
                <button onClick={() => setShowPasteModal(false)} className="p-1 text-gray-500 hover:text-gray-900 dark:hover:text-white rounded-full bg-gray-100 dark:bg-gray-800">
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="flex-1 flex flex-col min-h-0">
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
                  Paste your data (from Excel, Sheets, or CSV) into the text box below. Ensure the first column is Time/Date and the second is Production Rate.
                </p>
                <textarea
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder="Paste your data here (Ctrl+V or Cmd+V)..."
                  className="flex-1 w-full p-4 rounded-lg border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-[#0a0a0a] text-gray-900 dark:text-gray-100 font-mono text-sm resize-none focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                />
              </div>
              
              <div className="mt-4 flex justify-end gap-3">
                <button 
                  onClick={() => setShowPasteModal(false)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={processPastedText}
                  disabled={!pasteText.trim()}
                  className="px-4 py-2 text-sm font-medium bg-blue-500 hover:bg-blue-600 disabled:bg-blue-300 disabled:cursor-not-allowed text-white rounded-lg transition-colors"
                >
                  Process Data
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
