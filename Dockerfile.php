# PHP-FPM runtime
FROM php:8.3-fpm-alpine

WORKDIR /var/www/html

# Copy contact endpoint
COPY contact.php ./contact.php

EXPOSE 9000