# PHP-FPM runtime with msmtp for the contact endpoint
FROM php:8.3-fpm-alpine

RUN apk add --no-cache msmtp ca-certificates

COPY docker/php-entrypoint.sh /usr/local/bin/php-entrypoint.sh
RUN chmod +x /usr/local/bin/php-entrypoint.sh

WORKDIR /var/www/html

# Copy contact endpoint
COPY contact.php ./contact.php

EXPOSE 9000

ENTRYPOINT ["/usr/local/bin/php-entrypoint.sh"]
CMD ["php-fpm"]
