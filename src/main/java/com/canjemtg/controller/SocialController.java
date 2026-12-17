package com.canjemtg.controller;

import com.canjemtg.dto.SocialDtos.DirectMessageDto;
import com.canjemtg.dto.SocialDtos.FriendCollectionResponse;
import com.canjemtg.dto.SocialDtos.FriendDecksResponse;
import com.canjemtg.dto.SocialDtos.FriendRequestCreate;
import com.canjemtg.dto.SocialDtos.FriendSummaryDto;
import com.canjemtg.dto.SocialDtos.SendMessageRequest;
import com.canjemtg.dto.SocialDtos.SocialOverviewDto;
import com.canjemtg.service.SocialService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/social")
@RequiredArgsConstructor
@Tag(name = "Amigos y Ranking", description = "Gestión de amigos, solicitudes, chat directo, ranking y colecciones")
public class SocialController {

    private final SocialService socialService;

    @GetMapping("/overview")
    @Operation(summary = "Obtener amigos, solicitudes pendientes y ranking de colecciones")
    public SocialOverviewDto getOverview(@RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return socialService.getOverview(token);
    }

    @GetMapping("/users")
    @Operation(summary = "Buscar usuarios para enviar solicitudes de amistad")
    public List<FriendSummaryDto> searchUsers(
            @RequestParam(required = false, defaultValue = "") String q,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return socialService.searchUsers(q, token);
    }

    @PostMapping("/requests")
    @Operation(summary = "Enviar solicitud de amistad por @handle o correo")
    public SocialOverviewDto sendRequest(
            @Valid @RequestBody FriendRequestCreate request,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return socialService.sendFriendRequest(request.handleOrEmail(), token);
    }

    @PostMapping("/requests/{id}/accept")
    @Operation(summary = "Aceptar una solicitud de amistad recibida")
    public SocialOverviewDto acceptRequest(
            @PathVariable Long id,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return socialService.acceptRequest(id, token);
    }

    @DeleteMapping("/friendships/{id}")
    @Operation(summary = "Rechazar, cancelar o eliminar una amistad")
    public SocialOverviewDto removeFriendship(
            @PathVariable Long id,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return socialService.removeFriendship(id, token);
    }

    @GetMapping("/messages/{friendId}")
    @Operation(summary = "Obtener historial de chat directo con un amigo")
    public List<DirectMessageDto> getMessages(
            @PathVariable Long friendId,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return socialService.getConversation(friendId, token);
    }

    @PostMapping("/messages/{friendId}")
    @Operation(summary = "Enviar un mensaje directo a un amigo")
    public DirectMessageDto sendMessage(
            @PathVariable Long friendId,
            @Valid @RequestBody SendMessageRequest request,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return socialService.sendMessage(friendId, request.content(), token);
    }

    @GetMapping("/unread-messages")
    @Operation(summary = "Listar mensajes directos recibidos pendientes de leer")
    public List<DirectMessageDto> getUnreadMessages(
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return socialService.getUnreadMessages(token);
    }

    @PostMapping("/messages/{messageId}/read")
    @Operation(summary = "Marcar un mensaje directo como leído")
    public void markMessageRead(
            @PathVariable Long messageId,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        socialService.markMessageRead(messageId, token);
    }

    @PostMapping("/messages/read-all")
    @Operation(summary = "Marcar todos los mensajes directos recibidos como leídos")
    public void markAllMessagesRead(
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        socialService.markAllMessagesRead(token);
    }

    @GetMapping("/friends/{friendId}/collection")
    @Operation(summary = "Consultar la colección de un amigo (cartas, precios y uso en mazos)")
    public FriendCollectionResponse getFriendCollection(
            @PathVariable Long friendId,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return socialService.getFriendCollection(friendId, token);
    }

    @GetMapping("/friends/{friendId}/decks")
    @Operation(summary = "Consultar los mazos completos de un amigo en modo solo lectura")
    public FriendDecksResponse getFriendDecks(
            @PathVariable Long friendId,
            @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        return socialService.getFriendDecks(friendId, token);
    }
}
