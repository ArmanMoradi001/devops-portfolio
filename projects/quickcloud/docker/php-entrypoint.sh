#!/bin/sh
# Configure msmtp from environment variables, then start php-fpm.
# Keeps SMTP credentials out of the image and out of source code.
set -eu

if [ -n "${SMTP_HOST:-}" ]; then
    {
        echo "account default"
        echo "host ${SMTP_HOST}"
        echo "port ${SMTP_PORT:-587}"
        if [ -n "${SMTP_USER:-}" ]; then
            echo "auth on"
            echo "user ${SMTP_USER}"
            echo "password ${SMTP_PASSWORD:-}"
        else
            echo "auth off"
        fi
        echo "from ${CONTACT_FROM:-no-reply@quickcloud.local}"
        case "${SMTP_TLS:-on}" in
            off|none|no) ;;
            *)
                echo "tls on"
                echo "tls_trust_file /etc/ssl/certs/ca-certificates.crt"
                ;;
        esac
        echo "logfile /dev/stderr"
    } > /etc/msmtprc
    chmod 600 /etc/msmtprc

    echo 'sendmail_path = "/usr/bin/msmtp -t"' \
        > /usr/local/etc/php/conf.d/zz-msmtp.ini

    echo "[entrypoint] mail configured via ${SMTP_HOST}" >&2
else
    echo "[entrypoint] SMTP_HOST not set; mail() will report an error" >&2
fi

exec "$@"
