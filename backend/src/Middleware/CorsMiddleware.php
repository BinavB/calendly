<?php

namespace App\Middleware;

use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;
use Psr\Http\Server\MiddlewareInterface;
use Psr\Http\Server\RequestHandlerInterface;
use Slim\Psr7\Response;

class CorsMiddleware implements MiddlewareInterface
{
    public function process(
        ServerRequestInterface $request,
        RequestHandlerInterface $handler
    ): ResponseInterface {
        $allowed = explode(',', $_ENV['CORS_ORIGINS'] ?? 'http://localhost:5173');
        $origin  = $request->getHeaderLine('Origin');

        // Preflight
        if ($request->getMethod() === 'OPTIONS') {
            $response = new Response();
            return $this->addCorsHeaders($response, $origin, $allowed);
        }

        $response = $handler->handle($request);
        return $this->addCorsHeaders($response, $origin, $allowed);
    }

    private function addCorsHeaders(
        ResponseInterface $response,
        string $origin,
        array $allowed
    ): ResponseInterface {
        $allowOrigin = in_array($origin, $allowed, true) ? $origin : $allowed[0];

        return $response
            ->withHeader('Access-Control-Allow-Origin',      $allowOrigin)
            ->withHeader('Access-Control-Allow-Methods',     'GET,POST,PUT,PATCH,DELETE,OPTIONS')
            ->withHeader('Access-Control-Allow-Headers',     'Authorization, Content-Type, Accept')
            ->withHeader('Access-Control-Allow-Credentials', 'true')
            ->withHeader('Access-Control-Max-Age',           '86400');
    }
}
