# Monitoring & Alerting Setup Guide

> [!IMPORTANT]
> **Implementation Status**: Monitoring and alerting are not yet set up. This guide provides the complete setup instructions and must be implemented before production deployment (Timeline: 1-2 weeks before launch).

## 🎯 Goal: Production-Ready Monitoring


Setup comprehensive monitoring and alerting for the Center OAuth 2.0 system.

---

## 📊 Monitoring Stack Options

### Option 1: Cloud-Native (Recommended for AWS/GCP)
- **Metrics**: CloudWatch / Cloud Monitoring
- **Logs**: CloudWatch Logs / Cloud Logging  
- **APM**: AWS X-Ray / Cloud Trace
- **Alerts**: CloudWatch Alarms / Cloud Alerting

### Option 2: Self-Hosted (Recommended for On-Premise)
- **Metrics**: Prometheus
- **Visualization**: Grafana
- **Logs**: ELK Stack (Elasticsearch, Logstash, Kibana)
- **APM**: Jaeger / Zipkin
- **Alerts**: Alertmanager

### Option 3: SaaS (Easiest Setup)
- **All-in-One**: DataDog / New Relic / Dynatrace
- **Logs**: Loggly / Papertrail
- **APM**: AppDynamics
- **Errors**: Sentry

---

## 🚀 Quick Start: Prometheus + Grafana

### 1. Install Dependencies
```bash
npm install --save @willsoto/nestjs-prometheus prom-client
```

### 2. Add Prometheus Module
```typescript
// app.module.ts
import { PrometheusModule } from '@willsoto/nestjs-prometheus';

@Module({
  imports: [
    PrometheusModule.register({
      path: '/api/v1/metrics',
      defaultMetrics: {
        enabled: true,
      },
    }),
    // ... other modules
  ],
})
export class AppModule {}
```

### 3. Create Custom Metrics
```typescript
// common/services/metrics.service.ts
import { Injectable } from '@nestjs/common';
import { Counter, Histogram, Gauge } from 'prom-client';
import { InjectMetric } from '@willsoto/nestjs-prometheus';

@Injectable()
export class MetricsService {
  constructor(
    @InjectMetric('http_requests_total')
    private readonly httpRequestsTotal: Counter<string>,
    
    @InjectMetric('http_request_duration_seconds')
    private readonly httpRequestDuration: Histogram<string>,
    
    @InjectMetric('active_users')
    private readonly activeUsers: Gauge<string>,
  ) {}

  recordHttpRequest(method: string, route: string, statusCode: number) {
    this.httpRequestsTotal.inc({
      method,
      route,
      status_code: statusCode.toString(),
    });
  }

  recordRequestDuration(method: string, route: string, duration: number) {
    this.httpRequestDuration.observe(
      { method, route },
      duration / 1000 // Convert to seconds
    );
  }

  setActiveUsers(count: number) {
    this.activeUsers.set(count);
  }
}
```

### 4. Setup Prometheus
```yaml
# prometheus.yml
global:
  scrape_interval: 15s

scrape_configs:
  - job_name: 'center-oauth-api'
    static_configs:
      - targets: ['localhost:3001']
    metrics_path: '/api/v1/metrics'
```

### 5. Run with Docker Compose
```yaml
# docker-compose.monitoring.yml
version: '3.8'

services:
  prometheus:
    image: prom/prometheus:latest
    ports:
      - '9090:9090'
    volumes:
      - ./prometheus.yml:/etc/prometheus/prometheus.yml
      - prometheus-data:/prometheus
    command:
      - '--config.file=/etc/prometheus/prometheus.yml'

  grafana:
    image: grafana/grafana:latest
    ports:
      - '3000:3000'
    environment:
      - GF_SECURITY_ADMIN_PASSWORD=admin
    volumes:
      - grafana-data:/var/lib/grafana
    depends_on:
      - prometheus

volumes:
  prometheus-data:
  grafana-data:
```

```bash
docker-compose -f docker-compose.monitoring.yml up -d
```

---

## 📈 Key Metrics to Monitor

### Application Metrics
```typescript
// Metrics to track
const metrics = {
  // HTTP
  'http_requests_total': 'Total HTTP requests',
  'http_request_duration_seconds': 'HTTP request latency',
  'http_errors_total': 'Total HTTP errors',
  
  // Authentication
  'auth_login_attempts_total': 'Login attempts',
  'auth_login_failures_total': 'Failed logins',
  'auth_mfa_verifications_total': 'MFA verifications',
  
  // OAuth
  'oauth_token_issued_total': 'OAuth tokens issued',
  'oauth_token_revoked_total': 'OAuth tokens revoked',
  
  // Database
  'db_query_duration_seconds': 'Database query latency',
  'db_connection_pool_size': 'Active DB connections',
  
  // Cache
  'cache_hits_total': 'Cache hits',
  'cache_misses_total': 'Cache misses',
  'cache_hit_ratio': 'Cache hit ratio',
  
  // System
  'active_users': 'Currently active users',
  'active_sessions': 'Active sessions',
  'rate_limit_exceeded_total': 'Rate limit violations',
};
```

---

## 🔔 Alerting Rules

### Critical Alerts

```yaml
# alerting-rules.yml
groups:
  - name: critical
    interval: 30s
    rules:
      # High error rate
      - alert: HighErrorRate
        expr: rate(http_errors_total[5m]) > 0.05
        for: 5m
        labels:
          severity: critical
        annotations:
          summary: "High HTTP error rate detected"
          description: "Error rate is {{ $value }} errors/second"

      # Database connection pool exhausted
      - alert: DatabasePoolExhausted
        expr: db_connection_pool_size >= db_connection_pool_max * 0.9
        for: 2m
        labels:
          severity: critical
        annotations:
          summary: "Database connection pool nearly exhausted"

      # High response time
      - alert: HighResponseTime
        expr: histogram_quantile(0.95, http_request_duration_seconds) > 1.0
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "95th percentile response time > 1 second"

      # Too many failed logins
      - alert: BruteForceAttack
        expr: rate(auth_login_failures_total[5m]) > 10
        for: 2m
        labels:
          severity: critical
        annotations:
          summary: "Possible brute force attack detected"
          description: "{{ $value }} failed login attempts per second"
```

### Warning Alerts

```yaml
  - name: warnings
    interval: 1m
    rules:
      # Low cache hit ratio
      - alert: LowCacheHitRatio
        expr: cache_hit_ratio < 0.7
        for: 10m
        labels:
          severity: warning
        annotations:
          summary: "Cache hit ratio below 70%"

      # Memory usage high
      - alert: HighMemoryUsage
        expr: process_resident_memory_bytes > 1e9
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "Memory usage above 1GB"
```

---

## 📧 Alert Channels

### Slack Integration
```typescript
// common/services/alert.service.ts
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AlertService {
  private slackWebhookUrl: string;

  constructor(private configService: ConfigService) {
    this.slackWebhookUrl = this.configService.get('SLACK_WEBHOOK_URL');
  }

  async sendCriticalAlert(message: string, details?: any) {
    await fetch(this.slackWebhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: `🚨 CRITICAL: ${message}`,
        attachments: [
          {
            color: 'danger',
            fields: Object.entries(details || {}).map(([key, value]) => ({
              title: key,
              value: String(value),
              short: true,
            })),
          },
        ],
      }),
    });
  }
}
```

---

## 🎨 Grafana Dashboards

### Dashboard 1: Overview
```json
{
  "dashboard": {
    "title": "Center OAuth 2.0 - Overview",
    "panels": [
      {
        "title": "Request Rate",
        "targets": [
          {
            "expr": "rate(http_requests_total[5m])"
          }
        ]
      },
      {
        "title": "Error Rate",
        "targets": [
          {
            "expr": "rate(http_errors_total[5m])"
          }
        ]
      },
      {
        "title": "Response Time (p95)",
        "targets": [
          {
            "expr": "histogram_quantile(0.95, http_request_duration_seconds)"
          }
        ]
      }
    ]
  }
}
```

### Dashboard 2: Authentication
- Login attempts vs successes
- MFA verification rate
- Failed login attempts by IP
- Session duration distribution

### Dashboard 3: OAuth
- Token issuance rate
- Active tokens
- Token revocation rate
- Authorization code flow completion time

---

## 🔍 Log Aggregation

### ELK Stack Setup
```yaml
# docker-compose.elk.yml
version: '3.8'

services:
  elasticsearch:
    image: elasticsearch:8.11.0
    environment:
      - discovery.type=single-node
      - xpack.security.enabled=false
    ports:
      - '9200:9200'
    volumes:
      - es-data:/usr/share/elasticsearch/data

  logstash:
    image: logstash:8.11.0
    ports:
      - '5000:5000'
    volumes:
      - ./logstash.conf:/usr/share/logstash/pipeline/logstash.conf
    depends_on:
      - elasticsearch

  kibana:
    image: kibana:8.11.0
    ports:
      - '5601:5601'
    environment:
      - ELASTICSEARCH_URL=http://elasticsearch:9200
    depends_on:
      - elasticsearch

volumes:
  es-data:
```

### Winston to Logstash
```typescript
// winston-logger.service.ts
import * as winston from 'winston';
import 'winston-logstash';

const logstashTransport = new winston.transports.Logstash({
  port: 5000,
  host: 'localhost',
  node_name: 'center-oauth-api',
});

this.logger = winston.createLogger({
  transports: [
    logstashTransport,
    // ... other transports
  ],
});
```

---

## 🎯 Monitoring Checklist

### Infrastructure
- [ ] Prometheus installed and scraping metrics
- [ ] Grafana dashboards configured
- [ ] Alertmanager configured with receivers
- [ ] Log aggregation setup (ELK/CloudWatch/DataDog)

### Application
- [ ] Custom metrics implemented
- [ ] Health check endpoints exposed
- [ ] Request tracing enabled
- [ ] Error tracking configured (Sentry)

### Alerts
- [ ] Critical alerts configured
- [ ] Warning alerts configured  
- [ ] Alert channels tested (Slack/Email/PagerDuty)
- [ ] On-call rotation defined

### Dashboards
- [ ] Overview dashboard created
- [ ] Authentication dashboard created
- [ ] OAuth dashboard created
- [ ] Performance dashboard created
- [ ] Error tracking dashboard created

---

## 📞 On-Call Setup

### Rotation Schedule
```
Week 1: Developer A
Week 2: Developer B  
Week 3: Developer C
Week 4: Developer D
```

### Escalation Policy
1. **Level 1**: On-call engineer (5 min)
2. **Level 2**: Team lead (15 min)
3. **Level 3**: Engineering manager (30 min)

### PagerDuty Integration
```typescript
async sendPageDutyAlert(incident: {
  title: string;
  description: string;
  severity: 'critical' | 'error' | 'warning';
}) {
  await fetch('https://events.pagerduty.com/v2/enqueue', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Token token=${this.pagerDutyToken}`,
    },
    body: JSON.stringify({
      routing_key: this.routingKey,
      event_action: 'trigger',
      payload: {
        summary: incident.title,
        severity: incident.severity,
        source: 'center-oauth-api',
        custom_details: incident,
      },
    }),
  });
}
```

---

## 🎉 Next Steps

1. **Choose monitoring stack** based on infrastructure
2. **Deploy monitoring services** (Prometheus/Grafana or SaaS)
3. **Implement custom metrics** in application
4. **Configure dashboards** for visualization
5. **Setup alerts** with appropriate thresholds
6. **Test alert delivery** to all channels
7. **Define on-call rotation** and escalation
8. **Document runbooks** for common issues

**Timeline**: 1-2 weeks  
**Priority**: High (before production launch)  
**Owner**: DevOps + Backend Team
