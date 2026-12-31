<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: private, no-store');
header('X-Content-Type-Options: nosniff');
function reply($body,$status=200){
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
    exit;
}
function fail($message,$status=400){reply(['error'=>$message],$status);}
set_exception_handler(function(Throwable $e){
    error_log('Semia: '.get_class($e).' at line '.$e->getLine());
    fail('No se pudo acceder a la base de Semia. Volvé a intentar.',503);
});
function db(){
    $root=realpath($_SERVER['DOCUMENT_ROOT']);
    if (!$root || $root==='/') throw new RuntimeException();
    // Hostinger también puede alojar el subdominio debajo de public_html.
    $dir=dirname($root);
    if (preg_match('~^(.+)/public_html(?:/|$)~',$root,$m)) $dir=$m[1];
    $dir.='/.semia-private';
    umask(0077);
    if (!is_dir($dir) && !mkdir($dir,0700) && !is_dir($dir)) throw new RuntimeException();
    $pdo=new PDO('sqlite:'.$dir.'/semia.sqlite',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
    $pdo->exec('PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS accounts(name TEXT PRIMARY KEY, hash TEXT NOT NULL, data TEXT NOT NULL, rev INTEGER NOT NULL DEFAULT 1);
      CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,name TEXT NOT NULL,expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS attempts(ip TEXT PRIMARY KEY,n INTEGER,until INTEGER);');
    return $pdo;
}
$db=db();
if ($_SERVER['REQUEST_METHOD']==='GET') reply(['online'=>true]);
