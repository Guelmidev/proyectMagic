package com.canjemtg.repository;

import com.canjemtg.entity.AppUser;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AppUserRepository extends JpaRepository<AppUser, Long> {

    Optional<AppUser> findByEmailIgnoreCase(String email);

    Optional<AppUser> findByHandleIgnoreCase(String handle);

    Optional<AppUser> findByAuthToken(String authToken);

    List<AppUser> findAllByOrderByIdAsc();
}
