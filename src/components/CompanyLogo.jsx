import React, { useState, useEffect } from 'react';
import { Globe, Sparkles } from 'lucide-react';

/**
 * Cleanly extracts hostname/domain from any arbitrary URL input
 */
export function extractCleanDomain(rawUrl) {
  if (!rawUrl) return '';
  try {
    let clean = String(rawUrl).trim();
    clean = clean.replace(/^(https?:\/\/)?(www\.)?/i, '');
    clean = clean.split('/')[0].split('?')[0].split('#')[0].split(':')[0];
    return clean.toLowerCase();
  } catch {
    return '';
  }
}

/**
 * Returns Google's high-res 128px favicon URL for a domain
 */
export function getCompanyFaviconUrl(domain) {
  const clean = extractCleanDomain(domain);
  if (!clean) return '';
  return `https://www.google.com/s2/favicons?domain=${clean}&sz=128`;
}

/**
 * Robust Company Logo Component with multi-tier fallback chain
 */
export default function CompanyLogo({
  url = '',
  domain = '',
  logoUrl = '',
  companyName = '',
  alt = '',
  className = 'w-12 h-12 rounded-xl object-contain',
  containerClassName = '',
  fallbackInitials = true
}) {
  const cleanDomain = extractCleanDomain(domain || url);
  const displayName = companyName || cleanDomain || 'Brand';
  
  // Build fallback candidate sources
  const candidates = [];
  if (logoUrl && typeof logoUrl === 'string' && logoUrl.trim()) {
    candidates.push(logoUrl.trim());
  }
  if (cleanDomain) {
    candidates.push(`https://www.google.com/s2/favicons?domain=${cleanDomain}&sz=128`);
    candidates.push(`https://icon.horse/icon/${cleanDomain}`);
    candidates.push(`https://logo.clearbit.com/${cleanDomain}`);
  }

  const [candidateIndex, setCandidateIndex] = useState(0);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setCandidateIndex(0);
    setHasError(false);
  }, [logoUrl, cleanDomain]);

  const handleError = () => {
    if (candidateIndex < candidates.length - 1) {
      setCandidateIndex(prev => prev + 1);
    } else {
      setHasError(true);
    }
  };

  const currentSrc = candidates[candidateIndex];

  if (!hasError && currentSrc) {
    return (
      <img
        src={currentSrc}
        alt={alt || displayName}
        className={className}
        onError={handleError}
        loading="lazy"
      />
    );
  }

  // Graceful branded initial fallback if all image sources fail
  const initials = (displayName.replace(/^https?:\/\//i, '').replace(/^www\./i, '').charAt(0) || 'B').toUpperCase();

  return (
    <div
      className={`flex items-center justify-center font-bold text-white bg-gradient-to-br from-primary to-indigo-600 shadow-md ${className} ${containerClassName}`}
      title={displayName}
      aria-label={displayName}
    >
      <span className="text-sm font-extrabold select-none">{initials}</span>
    </div>
  );
}

/**
 * High-tech Orbital Scanning Container used across all analysis loading screens
 * Prominently presents the Logo of the reviewed website in the center
 */
export function OrbitalAnalysisLogo({
  url = '',
  domain = '',
  logoUrl = '',
  companyName = '',
  size = 'md', // 'sm', 'md', 'lg'
  subBadgeText = 'ANALYZING TARGET BRAND'
}) {
  const cleanDomain = extractCleanDomain(domain || url);
  const title = companyName || cleanDomain || 'Target Brand';

  const sizeDimensions = {
    sm: { orbit: 'w-24 h-24', inner: 'w-16 h-16', logo: 'w-10 h-10', dot: 'w-3 h-3' },
    md: { orbit: 'w-28 h-28', inner: 'w-20 h-20', logo: 'w-14 h-14', dot: 'w-3.5 h-3.5' },
    lg: { orbit: 'w-36 h-36', inner: 'w-24 h-24', logo: 'w-16 h-16', dot: 'w-4 h-4' }
  }[size] || { orbit: 'w-28 h-28', inner: 'w-20 h-20', logo: 'w-14 h-14', dot: 'w-3.5 h-3.5' };

  return (
    <div className="flex flex-col items-center justify-center text-center space-y-3">
      {/* Orbital Revolving Structure */}
      <div className={`relative ${sizeDimensions.orbit} flex items-center justify-center`}>
        {/* Outer Revolving Orbit Ring */}
        <div 
          className="absolute inset-0 rounded-full border-2 border-dashed border-primary/50 animate-spin" 
          style={{ animationDuration: '6s' }}
        />
        {/* Outer Pulsing Ping Ring */}
        <div className="absolute inset-2 rounded-full border-2 border-primary/30 animate-ping opacity-75" />
        
        {/* Revolving Orbiting Satellite Marker */}
        <div 
          className="absolute inset-0 animate-spin flex items-start justify-center"
          style={{ animationDuration: '3s' }}
        >
          <div className={`${sizeDimensions.dot} rounded-full bg-primary shadow-lg shadow-primary/80 -mt-1.5`} />
        </div>

        {/* Center Circular Company Logo Container */}
        <div className={`${sizeDimensions.inner} rounded-full bg-white dark:bg-slate-900 border-2 border-primary shadow-2xl flex items-center justify-center overflow-hidden p-2 z-10`}>
          <CompanyLogo
            url={url}
            domain={cleanDomain}
            logoUrl={logoUrl}
            companyName={companyName}
            className={`${sizeDimensions.logo} object-contain animate-pulse`}
          />
        </div>
      </div>

      {/* Target Brand Name and Domain Label */}
      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-bold uppercase tracking-wider">
          <Sparkles className="w-3 h-3 text-primary animate-pulse" />
          <span>{subBadgeText}</span>
        </div>
        <h3 className="text-lg font-bold text-slate-900 dark:text-white truncate max-w-sm">
          {title}
        </h3>
        {cleanDomain && (
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
            {cleanDomain}
          </p>
        )}
      </div>
    </div>
  );
}
