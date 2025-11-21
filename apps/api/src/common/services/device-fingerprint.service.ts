import { Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { UAParser } from 'ua-parser-js';

export interface DeviceFingerprint {
  hash: string;
  userAgent: string;
  browser: string;
  browserVersion: string;
  os: string;
  osVersion: string;
  device: string;
  platform: string;
}

@Injectable()
export class DeviceFingerprintService {
  /**
   * Generate device fingerprint from request headers
   * This creates a hash-based fingerprint for basic device tracking
   */
  generateFingerprint(
    userAgent: string,
    ipAddress: string,
    acceptLanguage?: string,
    acceptEncoding?: string,
  ): DeviceFingerprint {
    const parser = new UAParser(userAgent);
    const result = parser.getResult();

    // Create fingerprint components
    const components = {
      userAgent,
      browser: `${result.browser.name || 'Unknown'}`,
      browserVersion: result.browser.version || '',
      os: `${result.os.name || 'Unknown'}`,
      osVersion: result.os.version || '',
      device: result.device.model || result.device.type || 'Unknown',
      platform: result.cpu.architecture || 'Unknown',
      // Include partial IP (first 3 octets for IPv4) for geo-stability
      ipPartial: this.getPartialIp(ipAddress),
      acceptLanguage: acceptLanguage || '',
      acceptEncoding: acceptEncoding || '',
    };

    // Generate hash from components
    const fingerprintString = JSON.stringify(components);
    const hash = createHash('sha256').update(fingerprintString).digest('hex');

    return {
      hash,
      userAgent: components.userAgent,
      browser: components.browser,
      browserVersion: components.browserVersion,
      os: components.os,
      osVersion: components.osVersion,
      device: components.device,
      platform: components.platform,
    };
  }

  /**
   * Compare two fingerprints and return similarity score (0-1)
   */
  compareFingerprints(fp1: DeviceFingerprint, fp2: DeviceFingerprint): number {
    let matches = 0;
    let total = 0;

    // Exact hash match
    if (fp1.hash === fp2.hash) {
      return 1.0;
    }

    // Compare individual components
    const compareField = (field1: string, field2: string, weight: number) => {
      total += weight;
      if (field1 === field2) {
        matches += weight;
      }
    };

    compareField(fp1.browser, fp2.browser, 2);
    compareField(fp1.browserVersion, fp2.browserVersion, 1);
    compareField(fp1.os, fp2.os, 2);
    compareField(fp1.osVersion, fp2.osVersion, 1);
    compareField(fp1.device, fp2.device, 1);
    compareField(fp1.platform, fp2.platform, 1);

    return total > 0 ? matches / total : 0;
  }

  /**
   * Check if fingerprint change is suspicious
   * Returns true if the device appears to have changed significantly
   */
  isSuspiciousChange(
    oldFingerprint: DeviceFingerprint,
    newFingerprint: DeviceFingerprint,
  ): boolean {
    const similarity = compareFingerprints(oldFingerprint, newFingerprint);

    // If similarity is below 50%, consider it suspicious
    if (similarity < 0.5) {
      return true;
    }

    // Check for specific suspicious changes
    const osChanged = oldFingerprint.os !== newFingerprint.os;
    const browserChanged = oldFingerprint.browser !== newFingerprint.browser;

    // Both OS and browser changed is highly suspicious
    if (osChanged && browserChanged) {
      return true;
    }

    return false;
  }

  /**
   * Get partial IP address (first 3 octets for IPv4, first 4 segments for IPv6)
   */
  private getPartialIp(ipAddress: string): string {
    if (!ipAddress) {
      return '';
    }

    // IPv4
    if (ipAddress.includes('.')) {
      const parts = ipAddress.split('.');
      return parts.slice(0, 3).join('.');
    }

    // IPv6
    if (ipAddress.includes(':')) {
      const parts = ipAddress.split(':');
      return parts.slice(0, 4).join(':');
    }

    return '';
  }

  /**
   * Parse User-Agent for detailed device information
   */
  parseUserAgent(userAgent: string): {
    browser: { name: string; version: string };
    os: { name: string; version: string };
    device: { type: string; model: string; vendor: string };
    cpu: { architecture: string };
  } {
    const parser = new UAParser(userAgent);
    const result = parser.getResult();

    return {
      browser: {
        name: result.browser.name || 'Unknown',
        version: result.browser.version || '',
      },
      os: {
        name: result.os.name || 'Unknown',
        version: result.os.version || '',
      },
      device: {
        type: result.device.type || '',
        model: result.device.model || '',
        vendor: result.device.vendor || '',
      },
      cpu: {
        architecture: result.cpu.architecture || '',
      },
    };
  }
}

// Helper function for fingerprint comparison
function compareFingerprints(fp1: DeviceFingerprint, fp2: DeviceFingerprint): number {
  const service = new DeviceFingerprintService();
  return service.compareFingerprints(fp1, fp2);
}