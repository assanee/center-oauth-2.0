import { PipeTransform, Injectable, ArgumentMetadata, BadRequestException } from '@nestjs/common';
import DOMPurify from 'isomorphic-dompurify';

/**
 * Global sanitization pipe to prevent XSS attacks
 * Sanitizes all string inputs using DOMPurify
 */
@Injectable()
export class SanitizationPipe implements PipeTransform {
  /**
   * Transform and sanitize input value
   * @param value - Input value to sanitize
   * @param metadata - Metadata about the parameter
   * @returns Sanitized value
   */
  transform(value: any, metadata: ArgumentMetadata) {
    if (value === null || value === undefined) {
      return value;
    }

    // Sanitize strings
    if (typeof value === 'string') {
      return this.sanitizeString(value);
    }

    // Recursively sanitize objects
    if (typeof value === 'object' && !Array.isArray(value)) {
      return this.sanitizeObject(value);
    }

    // Recursively sanitize arrays
    if (Array.isArray(value)) {
      return value.map(item => this.transform(item, metadata));
    }

    // Return other types as-is (numbers, booleans, etc.)
    return value;
  }

  /**
   * Sanitize a string value
   * @param value - String to sanitize
   * @returns Sanitized string
   */
  private sanitizeString(value: string): string {
    // Clean HTML/script tags but preserve allowed formatting
    const sanitized = DOMPurify.sanitize(value, {
      ALLOWED_TAGS: [], // No HTML tags allowed
      ALLOWED_ATTR: [], // No attributes allowed
      KEEP_CONTENT: true, // Keep text content
    });

    return sanitized.trim();
  }

  /**
   * Recursively sanitize object properties
   * @param obj - Object to sanitize
   * @returns Sanitized object
   */
  private sanitizeObject(obj: any): any {
    const sanitized: any = {};

    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        const value = obj[key];

        if (typeof value === 'string') {
          sanitized[key] = this.sanitizeString(value);
        } else if (typeof value === 'object' && value !== null) {
          sanitized[key] = Array.isArray(value) 
            ? value.map(item => this.transform(item, {} as ArgumentMetadata))
            : this.sanitizeObject(value);
        } else {
          sanitized[key] = value;
        }
      }
    }

    return sanitized;
  }
}
