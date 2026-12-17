import { PublishCommand, SNSClient } from '@aws-sdk/client-sns';
import type { Alert } from '../../../shared/types';

const sns = new SNSClient({});

export async function dispatchAlertEmail(
  alert: Alert,
  channel: 'EMAIL' | 'BACKUP_EMAIL',
  failDelivery: boolean
): Promise<Alert['deliveryAttempts'][number]> {
  const at = new Date().toISOString();
  const topicArn = process.env.ALERT_TOPIC_ARN;

  if (failDelivery || !topicArn) {
    return { channel, status: 'FAILED', at };
  }

  try {
    const lines = [
      `[${alert.severityLabel}] ${alert.title}`,
      '',
      alert.message,
      `Suggested action: ${alert.suggestedAction}`,
      ...(alert.emergencyLine ? ['', alert.emergencyLine] : []),
      '',
      `Channel: ${channel}`
    ];

    await sns.send(
      new PublishCommand({
        TopicArn: topicArn,
        Subject: `[Sardi Saathi ${alert.severityLabel}] ${alert.title}`.slice(0, 100),
        Message: lines.join('\n')
      })
    );

    return { channel, status: 'SENT', at };
  } catch (err) {
    console.error('SNS publish failed:', err);
    return { channel, status: 'FAILED', at };
  }
}