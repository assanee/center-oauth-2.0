import { Controller, Post, Body, HttpCode, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';

/**
 * CSP Violation Report DTO
 */
class CspReportDto {
  'csp-report': {
    'document-uri': string;
    'violated-directive': string;
    'effective-directive': string;
    'original-policy': string;
    'blocked-uri'?: string;
    'status-code'?: number;
    'script-sample'?: string;
    'source-file'?: string;
    'line-number'?: number;
    'column-number'?: number;
  };
}

/**
 * Controller to handle Content Security Policy violation reports
 */
@ApiTags('Security')
@Controller('csp-report')
export class CspReportController {
  private readonly logger = new Logger(CspReportController.name);

  /**
   * Receive and log CSP violation reports
   * @param report - CSP violation report
   */
  @Post()
  @HttpCode(204)
  @ApiOperation({ 
    summary: 'Receive CSP violation reports',
    description: 'Endpoint for browsers to report Content Security Policy violations'
  })
  @ApiResponse({ 
    status: 204, 
    description: 'Report received successfully' 
  })
  async handleCspReport(@Body() report: CspReportDto): Promise<void> {
    const violation = report['csp-report'];

    // Log the violation with detailed information
    this.logger.warn('CSP Violation Detected', {
      documentUri: violation['document-uri'],
      violatedDirective: violation['violated-directive'],
      effectiveDirective: violation['effective-directive'],
      blockedUri: violation['blocked-uri'],
      sourceFile: violation['source-file'],
      lineNumber: violation['line-number'],
      columnNumber: violation['column-number'],
      scriptSample: violation['script-sample'],
      timestamp: new Date().toISOString(),
    });

    // In production, you might want to:
    // 1. Store violations in database for analysis
    // 2. Send alerts for critical violations
    // 3. Aggregate violations for monitoring
    // 4. Track violation trends over time

    // TODO: Implement production-grade CSP violation tracking
    // - Store in database
    // - Send to monitoring service (e.g., Sentry, DataDog)
    // - Alert on critical violations
  }
}
