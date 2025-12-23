import { useState, useEffect } from 'react';

// Hook for detecting mobile devices and touch capabilities
export const useMobileDetection = () => {
  const [deviceInfo, setDeviceInfo] = useState({
    isMobile: false,
    isTablet: false,
    isDesktop: true,
    isTouchDevice: false,
    isIOS: false,
    isAndroid: false,
    userAgent: '',
    screenSize: {
      width: 0,
      height: 0
    },
    orientation: 'portrait'
  });

  useEffect(() => {
    const detectDevice = () => {
      const userAgent = navigator.userAgent || navigator.vendor || window.opera;
      const width = window.innerWidth;
      const height = window.innerHeight;
      
      // Touch device detection
      const isTouchDevice = (
        'ontouchstart' in window ||
        navigator.maxTouchPoints > 0 ||
        navigator.msMaxTouchPoints > 0
      );

      // Mobile detection
      const mobileRegex = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i;
      const isMobileUA = mobileRegex.test(userAgent);

      // iOS detection
      const isIOS = /iPad|iPhone|iPod/.test(userAgent) && !window.MSStream;

      // Android detection
      const isAndroid = /Android/.test(userAgent);

      // Screen size based detection
      const isMobileSize = width <= 768;
      const isTabletSize = width > 768 && width <= 1024;

      // Combined mobile detection
      const isMobile = isMobileUA || (isMobileSize && isTouchDevice);
      const isTablet = (isTabletSize && isTouchDevice) || /iPad/.test(userAgent);
      const isDesktop = !isMobile && !isTablet;

      // Orientation
      const orientation = height > width ? 'portrait' : 'landscape';

      setDeviceInfo({
        isMobile,
        isTablet,
        isDesktop,
        isTouchDevice,
        isIOS,
        isAndroid,
        userAgent,
        screenSize: { width, height },
        orientation
      });
    };

    // Initial detection
    detectDevice();

    // Listen for resize events
    const handleResize = () => {
      detectDevice();
    };

    // Listen for orientation changes
    const handleOrientationChange = () => {
      // Delay to allow for proper resize
      setTimeout(detectDevice, 100);
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleOrientationChange);

    // Cleanup
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleOrientationChange);
    };
  }, []);

  return deviceInfo;
};

// Hook for device-specific optimizations
export const useDeviceOptimizations = () => {
  const deviceInfo = useMobileDetection();
  const [optimizations, setOptimizations] = useState({
    shouldPreventZoom: false,
    shouldUseLargeTargets: false,
    shouldMinimizeAnimations: false,
    shouldUseLowQualityImages: false
  });

  useEffect(() => {
    const newOptimizations = {
      shouldPreventZoom: deviceInfo.isMobile && deviceInfo.isIOS,
      shouldUseLargeTargets: deviceInfo.isTouchDevice,
      shouldMinimizeAnimations: deviceInfo.isMobile && navigator.connection?.effectiveType === 'slow-2g',
      shouldUseLowQualityImages: navigator.connection?.effectiveType === 'slow-2g'
    };

    setOptimizations(newOptimizations);
  }, [deviceInfo]);

  return {
    ...deviceInfo,
    ...optimizations
  };
};

// Hook for managing mobile-specific behaviors
export const useMobileBehaviors = () => {
  const deviceInfo = useMobileDetection();

  useEffect(() => {
    if (deviceInfo.isMobile) {
      // Prevent pull-to-refresh on mobile
      document.body.style.overscrollBehavior = 'contain';
      
      // Improve touch scrolling on iOS
      if (deviceInfo.isIOS) {
        document.body.style.webkitOverflowScrolling = 'touch';
      }

      // Prevent zooming on input focus for iOS
      if (deviceInfo.isIOS) {
        const viewport = document.querySelector('meta[name=viewport]');
        if (viewport) {
          const currentContent = viewport.getAttribute('content');
          if (!currentContent.includes('maximum-scale')) {
            viewport.setAttribute('content', currentContent + ', maximum-scale=1.0');
          }
        }
      }
    }

    return () => {
      // Cleanup if needed
      if (deviceInfo.isMobile) {
        document.body.style.overscrollBehavior = 'auto';
      }
    };
  }, [deviceInfo.isMobile, deviceInfo.isIOS]);

  // Helper functions
  const addToHomeScreen = () => {
    // This would be implemented based on the PWA install prompt
    console.log('Add to home screen functionality');
  };

  const shareContent = async (data) => {
    if (navigator.share && deviceInfo.isMobile) {
      try {
        await navigator.share(data);
        return true;
      } catch (err) {
        console.log('Error sharing:', err);
        return false;
      }
    }
    return false;
  };

  const vibrate = (pattern = [200]) => {
    if (navigator.vibrate && deviceInfo.isMobile) {
      navigator.vibrate(pattern);
    }
  };

  return {
    ...deviceInfo,
    addToHomeScreen,
    shareContent,
    vibrate
  };
};